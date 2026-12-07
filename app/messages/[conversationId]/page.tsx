"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { messagesBasePath, messagesScopeFromPath } from "@/lib/messages-scope";
import { useSupabaseUser } from "@/hooks/use-supabase-user";
import { createClient } from "@/lib/supabase/client";
import { fetchWithTimeout } from "@/lib/fetch-with-timeout";
import { safeDisplayName } from "@/lib/safe-display-name";
import { isAbortLikeError } from "@/lib/is-abort-like-error";
import { ModerationMenu } from "@/components/moderation/ModerationMenu";
import { shrinkPhotoForChat } from "@/lib/chat/shrink-photo";

/** 写真だけを送ったときに入る文字（吹き出しには出さない） */
const PHOTO_ONLY_TEXT = "写真を送りました";
/** 1回に送れる写真の数 */
const STAGED_MAX = 4;
/** 既読を確かめる間隔 */
const READ_POLL_MS = 15_000;

const AUTH_DISABLED = process.env.NEXT_PUBLIC_AUTH_DISABLED === "true";
const API_CREDENTIALS: RequestInit = { credentials: "include" };

const C = {
  bg: "#ffffff",
  surface: "#ffffff",
  received: "#efefef",
  input: "#f2f2f2",
  border: "#efefef",
  t1: "#19170f",
  t2: "#5a5448",
  t3: "#8e8e8e",
  green: "#2e8a5a",
  greenL: "#eaf4f0",
} as const;

const BUBBLE_R = 20;
const BUBBLE_TIGHT = 5;
const CLUSTER_MS = 5 * 60 * 1000;

function bubbleRadius(isOwn: boolean, isFirst: boolean, isLast: boolean): string {
  const r = `${BUBBLE_R}px`;
  const t = `${BUBBLE_TIGHT}px`;
  if (isOwn) {
    if (isFirst && isLast) return r;
    if (isFirst) return `${r} ${r} ${t} ${r}`;
    if (isLast) return `${r} ${t} ${r} ${r}`;
    return `${r} ${t} ${t} ${r}`;
  }
  if (isFirst && isLast) return r;
  if (isFirst) return `${r} ${r} ${r} ${t}`;
  if (isLast) return `${t} ${r} ${r} ${r}`;
  return `${t} ${r} ${r} ${t}`;
}

const LINE_H = 22;
const INPUT_MAX_LINES = 4;
const INPUT_MAX_H = LINE_H * INPUT_MAX_LINES;

function resizeComposer(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = `${LINE_H}px`;
  el.style.height = `${Math.min(el.scrollHeight, INPUT_MAX_H)}px`;
}

type Message = {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  created_at: string;
  image_path?: string | null;
  /** 写真を見るための期限つき URL（サーバーがつける） */
  image_url?: string | null;
};

/** 送った直後にすぐ出す吹き出し。サーバーに届いたら本物のメッセージに置きかわる */
type PendingMessage = {
  tempId: string;
  content: string;
  created_at: string;
  status: "sending" | "failed";
  /** 写真を送っているとき：手元の写真と、その仮の表示 */
  photo?: File;
  previewUrl?: string;
};

function relationLabel(conversationKind: string): string {
  if (conversationKind === "follow_dm") return "フォロー";
  if (conversationKind === "general") return "手伝い";
  return "参加";
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" });
}

const WEEKDAY_JA = ["日", "月", "火", "水", "木", "金", "土"] as const;

/** 日付の区切り：「今日」「昨日」、それより前は「11月18日（水）」 */
function formatDateSep(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  if (diff < 86400000 && d.getDate() === now.getDate()) return "今日";
  if (diff < 172800000) return "昨日";
  return `${d.getMonth() + 1}月${d.getDate()}日（${WEEKDAY_JA[d.getDay()]}）`;
}

/** 主催者がよく使う返事（押すと入力欄に入る。送る前に直せる） */
const QUICK_REPLIES = [
  "ありがとうございます！",
  "当日お待ちしています。",
  "確認して折り返しご連絡します。",
  "くわしくはイベントのページをご覧ください。",
];

/** 参加者がよく使う返事 */
const MEMBER_QUICK_REPLIES = [
  "ありがとうございます！",
  "承知しました。",
  "当日よろしくお願いします。",
  "もう少し教えてください。",
];

export default function ConversationPage() {
  // 主催者のチャット（/organizer/messages/…）から開いたときは、主催者のチャットの一覧に戻る
  const listHref = messagesBasePath(messagesScopeFromPath(usePathname()));
  const routeParams = useParams<{ conversationId?: string | string[] }>();
  const { user, loading: authLoading } = useSupabaseUser();
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [eventId, setEventId] = useState<string | null>(null);
  const [eventTitle, setEventTitle] = useState<string | null>(null);
  const [counterpartName, setCounterpartName] = useState<string | null>(null);
  const [counterpartAvatarUrl, setCounterpartAvatarUrl] = useState<string | null>(null);
  const [counterpartUserId, setCounterpartUserId] = useState<string | null>(null);
  const [myRole, setMyRole] = useState<"organizer" | "volunteer">("volunteer");
  const [conversationKind, setConversationKind] = useState<string>("event_inquiry");
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [pending, setPending] = useState<PendingMessage[]>([]);
  const [keyboardInset, setKeyboardInset] = useState(0);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [viewingPhoto, setViewingPhoto] = useState<string | null>(null);
  /** 相手が最後に読んだ時刻（既読の表示に使う） */
  const [otherLastReadAt, setOtherLastReadAt] = useState<string | null>(null);
  /** 選んだけれど、まだ送っていない写真（送信ボタンで送る） */
  const [staged, setStaged] = useState<{ id: string; file: File; previewUrl: string }[]>([]);

  useEffect(() => {
    const raw = routeParams?.conversationId;
    if (typeof raw === "string" && raw.length > 0) { setConversationId(raw); return; }
    if (Array.isArray(raw) && raw[0]) { setConversationId(raw[0]); return; }
    setConversationId(null);
  }, [routeParams]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => setKeyboardInset(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)));
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => { vv.removeEventListener("resize", update); vv.removeEventListener("scroll", update); };
  }, []);

  useEffect(() => {
    if (!conversationId) return;
    const controller = new AbortController();
    setEventId(null); setEventTitle(null); setCounterpartName(null); setCounterpartAvatarUrl(null); setCounterpartUserId(null);
    setMyRole("volunteer"); setConversationKind("event_inquiry");
    fetchWithTimeout(`/api/messages/conversations/${conversationId}/meta`, {
      ...API_CREDENTIALS,
      signal: controller.signal,
    })
      .then(async (r) => {
        if (controller.signal.aborted || r.status === 499) return;
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data?.error ?? "メタ情報の取得に失敗しました");
        setEventId(data?.eventId ?? null);
        setEventTitle(data?.eventTitle ?? null);
        setMyRole(data?.myRole === "organizer" ? "organizer" : "volunteer");
        setConversationKind(typeof data?.conversationKind === "string" ? data.conversationKind : "event_inquiry");
        setCounterpartName(data?.counterpartDisplayName ?? null);
        setCounterpartAvatarUrl(typeof data?.counterpartAvatarUrl === "string" ? data.counterpartAvatarUrl : null);
        setCounterpartUserId(typeof data?.counterpartUserId === "string" ? data.counterpartUserId : null);
      })
      .catch((e) => {
        if (!controller.signal.aborted && !isAbortLikeError(e)) {
          console.warn("conversation meta fetch failed:", e);
        }
      });
    return () => controller.abort();
  }, [conversationId]);

  const currentUserId = user?.id ?? (AUTH_DISABLED ? "dev-user" : null);

  useEffect(() => {
    if (!conversationId || !currentUserId) return;
    const supabase = createClient();
    if (!supabase) { setLoading(false); return; }
    const controller = new AbortController();
    setLoading(true); setError(null);

    (async () => {
      try {
        const msgRes = await fetchWithTimeout(`/api/messages/conversations/${conversationId}/messages`, {
          ...API_CREDENTIALS,
          signal: controller.signal,
        });
        if (controller.signal.aborted || msgRes.status === 499) return;
        if (msgRes.ok) setMessages(await msgRes.json());
        else setError("メッセージの取得に失敗しました");
        await fetch(`/api/messages/conversations/${conversationId}/read`, {
          method: "POST",
          ...API_CREDENTIALS,
          signal: controller.signal,
        });
      } catch (e) {
        if (!controller.signal.aborted && !isAbortLikeError(e)) {
          setError("通信に失敗しました");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();

    const channel = supabase.channel(`messages:${conversationId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${conversationId}` }, (payload) => {
        const newRow = payload.new as Message;
        if (newRow.sender_id !== currentUserId && document.visibilityState === "visible") {
          // 画面を開いているときに届いたら、そのまま既読にする
          void fetch(`/api/messages/conversations/${conversationId}/read`, { method: "POST", ...API_CREDENTIALS }).catch(() => {});
        }
        if (newRow.image_path) {
          // 写真は見るための URL をサーバーにつけてもらう必要があるので、読み直す
          void fetchWithTimeout(`/api/messages/conversations/${conversationId}/messages`, API_CREDENTIALS)
            .then(async (r) => { if (r.ok) setMessages(await r.json()); })
            .catch(() => {});
          return;
        }
        setMessages((prev) => prev.some((m) => m.id === newRow.id) ? prev : [...prev, newRow]);
      })
      .subscribe();

    return () => {
      controller.abort();
      supabase.removeChannel(channel);
    };
  }, [conversationId, currentUserId]);

  // 相手が読んだかどうかを、開いている間は15秒ごとに確かめる
  useEffect(() => {
    if (!conversationId || !currentUserId) return;
    let stopped = false;
    const load = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch(`/api/messages/conversations/${conversationId}/read`, API_CREDENTIALS);
        if (!res.ok || stopped) return;
        const body = (await res.json()) as { otherLastReadAt?: string | null };
        setOtherLastReadAt(body.otherLastReadAt ?? null);
      } catch {
        // 次の回にまた確かめる
      }
    };
    void load();
    const timer = window.setInterval(() => void load(), READ_POLL_MS);
    const onVisible = () => void load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [conversationId, currentUserId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, pending]);

  /** 1通送る。すぐ吹き出しを出し、失敗したら「もう一度送る」を出す */
  const sendText = useCallback(async (text: string, retryTempId?: string) => {
    if (!text || !conversationId || !currentUserId) return;
    const tempId = retryTempId ?? `tmp-${Date.now()}`;
    setPending((prev) =>
      retryTempId
        ? prev.map((p) => (p.tempId === tempId ? { ...p, status: "sending" } : p))
        : [...prev, { tempId, content: text, created_at: new Date().toISOString(), status: "sending" }]
    );
    setSending(true);
    setError(null);
    try {
      const res = await fetch(`/api/messages/conversations/${conversationId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        ...API_CREDENTIALS,
        body: JSON.stringify({ content: text }),
      });
      if (!res.ok) throw new Error("send failed");
      const r2 = await fetchWithTimeout(`/api/messages/conversations/${conversationId}/messages`, API_CREDENTIALS);
      if (r2.ok) setMessages(await r2.json());
      setPending((prev) => prev.filter((p) => p.tempId !== tempId));
    } catch {
      setPending((prev) => prev.map((p) => (p.tempId === tempId ? { ...p, status: "failed" } : p)));
    } finally {
      setSending(false);
    }
  }, [conversationId, currentUserId]);

  /** 写真を1枚送る。送る前に小さくし、送っている間は手元の写真を出しておく */
  const sendPhoto = useCallback(async (photo: File, retryTempId?: string) => {
    if (!conversationId || !currentUserId) return;
    const tempId = retryTempId ?? `tmp-${Date.now()}`;
    if (retryTempId) {
      setPending((prev) => prev.map((p) => (p.tempId === tempId ? { ...p, status: "sending" } : p)));
    } else {
      const previewUrl = URL.createObjectURL(photo);
      setPending((prev) => [
        ...prev,
        { tempId, content: "", created_at: new Date().toISOString(), status: "sending", photo, previewUrl },
      ]);
    }
    setError(null);
    try {
      const small = await shrinkPhotoForChat(photo);
      const form = new FormData();
      form.append("photo", small);
      const res = await fetch(`/api/messages/conversations/${conversationId}/photo`, {
        method: "POST",
        ...API_CREDENTIALS,
        body: form,
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        if (typeof body.error === "string") setError(body.error);
        throw new Error("send failed");
      }
      const r2 = await fetchWithTimeout(`/api/messages/conversations/${conversationId}/messages`, API_CREDENTIALS);
      if (r2.ok) setMessages(await r2.json());
      setPending((prev) => {
        const done = prev.find((p) => p.tempId === tempId);
        if (done?.previewUrl) URL.revokeObjectURL(done.previewUrl);
        return prev.filter((p) => p.tempId !== tempId);
      });
    } catch {
      setPending((prev) => prev.map((p) => (p.tempId === tempId ? { ...p, status: "failed" } : p)));
    }
  }, [conversationId, currentUserId]);

  /** 写真を選んだら、入力欄の上に並べるだけ（送るのは送信ボタンを押したとき） */
  const handlePickPhoto = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    setStaged((prev) => {
      const room = Math.max(0, STAGED_MAX - prev.length);
      const added = files.slice(0, room).map((file, i) => ({
        id: `${Date.now()}-${i}`,
        file,
        previewUrl: URL.createObjectURL(file),
      }));
      return [...prev, ...added];
    });
  }, []);

  const removeStaged = useCallback((id: string) => {
    setStaged((prev) => {
      const target = prev.find((x) => x.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((x) => x.id !== id);
    });
  }, []);

  const handleSend = useCallback(() => {
    const text = content.trim();
    if ((!text && staged.length === 0) || sending) return;
    // 写真を先に、文章はそのあとに別のメッセージで送る
    for (const s of staged) {
      URL.revokeObjectURL(s.previewUrl);
      void sendPhoto(s.file);
    }
    setStaged([]);
    if (text) {
      setContent("");
      void sendText(text);
    }
  }, [content, staged, sending, sendText, sendPhoto]);

  useEffect(() => {
    resizeComposer(inputRef.current);
  }, [content]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing || e.key === "Process") return;
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }, [handleSend]);

  if (authLoading || !conversationId) {
    return <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}><p style={{ fontSize: 14, color: C.t3 }}>読み込み中...</p></div>;
  }
  if (!currentUserId) {
    return (
      <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16, padding: "0 16px" }}>
        <p style={{ color: C.t2 }}>ログインするとメッセージを利用できます</p>
        <Link href={`/auth?next=${listHref}/${conversationId}`} style={{ color: C.green, textDecoration: "underline" }}>ログイン</Link>
      </div>
    );
  }

  const canSend = (content.trim().length > 0 || staged.length > 0) && !sending;
  /** 主催者のチャットから開いたとき（色を主催者画面にそろえ、よく使う返事を出す） */
  const org = listHref.startsWith("/organizer");
  // 主催者・利用者とも、自分の吹き出しは深い緑にそろえる
  const OWN = "#173f2c";
  const rel = org && conversationKind === "general" ? "ボランティア" : relationLabel(conversationKind);
  // 表示名にメールアドレスが入っている人がいるので、そのときは出さない
  const name = safeDisplayName(
    counterpartName,
    myRole === "organizer" ? (conversationKind === "general" ? "応募者さん" : "参加者さん") : "相手"
  );
  const nameInitial = name.slice(0, 1).toUpperCase() || "?";

  /** 相手が読んだ、自分のいちばん新しいメッセージ（ここに「既読」を出す） */
  const readUpTo = otherLastReadAt ? Date.parse(otherLastReadAt) : NaN;
  let lastReadOwnId: string | null = null;
  if (!Number.isNaN(readUpTo)) {
    for (const m of messages) {
      if (m.sender_id === currentUserId && Date.parse(m.created_at) <= readUpTo) lastReadOwnId = m.id;
    }
  }

  type MsgItem =
    | { type: "date"; label: string }
    | { type: "msg"; msg: Message; isOwn: boolean; isFirst: boolean; isLast: boolean; showTime: boolean };
  const items: MsgItem[] = [];
  let lastDate = "";

  messages.forEach((m, i) => {
    const dateStr = m.created_at.slice(0, 10);
    if (dateStr !== lastDate) {
      items.push({ type: "date", label: formatDateSep(m.created_at) });
      lastDate = dateStr;
    }
    const isOwn = m.sender_id === currentUserId;
    const prev = messages[i - 1];
    const next = messages[i + 1];
    const t = new Date(m.created_at).getTime();
    const samePrev =
      !!prev &&
      prev.sender_id === m.sender_id &&
      prev.created_at.slice(0, 10) === dateStr &&
      t - new Date(prev.created_at).getTime() < CLUSTER_MS;
    const sameNext =
      !!next &&
      next.sender_id === m.sender_id &&
      next.created_at.slice(0, 10) === dateStr &&
      new Date(next.created_at).getTime() - t < CLUSTER_MS;
    items.push({
      type: "msg",
      msg: m,
      isOwn,
      isFirst: !samePrev,
      isLast: !sameNext,
      showTime: !sameNext,
    });
  });

  return (
    <div
      className="ms-anim-up"
      style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "hidden", background: C.bg, ...(keyboardInset > 0 ? { paddingBottom: keyboardInset } : {}) }}>

      {/* スマホでは上の帯（グローバル）を出さないので、時計・ダイナミックアイランドの分をここで空ける */}
      <div
        className="pt-[6px] max-[1099px]:pt-[calc(6px+env(safe-area-inset-top,0px))]"
        style={{ display: "flex", alignItems: "center", gap: 10, borderBottom: `1px solid ${C.border}`, flexShrink: 0, background: C.surface, paddingRight: 8, paddingBottom: 8, paddingLeft: 4 }}
      >
        <Link
          href={listHref}
          className="min-[1100px]:hidden"
          aria-label="一覧に戻る"
          style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 44, height: 44, color: C.t1, textDecoration: "none", flexShrink: 0 }}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" style={{ width: 22, height: 22, strokeWidth: 1.8 }}>
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </Link>
        <div
          style={{
            width: 32,
            height: 32,
            borderRadius: "50%",
            overflow: "hidden",
            flexShrink: 0,
            background: C.greenL,
            color: C.green,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          {counterpartAvatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={counterpartAvatarUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          ) : (
            nameInitial
          )}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
            <span className="ms-ctx-name" style={{ fontSize: 15, fontWeight: 700, color: C.t1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", letterSpacing: "-0.2px", minWidth: 0 }}>
              {name}
            </span>
            <span
              style={
                org
                  ? conversationKind === "general"
                    ? { flexShrink: 0, fontSize: 10.5, fontWeight: 700, color: "#c0507a", background: "#fbe9f0", borderRadius: 999, padding: "1px 7px" }
                    : { flexShrink: 0, fontSize: 10.5, fontWeight: 700, color: "#b0641f", background: "#fdf1e4", borderRadius: 999, padding: "1px 7px" }
                  : conversationKind === "general"
                    ? { flexShrink: 0, fontSize: 10.5, fontWeight: 700, color: "#c0507a", background: "#fbe9f0", borderRadius: 999, padding: "1px 7px" }
                    : conversationKind === "follow_dm"
                      ? { flexShrink: 0, fontSize: 10.5, fontWeight: 700, color: "#2d6b4a", background: "#e8f1ec", borderRadius: 999, padding: "1px 7px" }
                      : { flexShrink: 0, fontSize: 10.5, fontWeight: 700, color: "#b0641f", background: "#fdf1e4", borderRadius: 999, padding: "1px 7px" }
              }
            >
              {rel}
            </span>
          </div>
          {eventId ? (
            <Link
              // 主催者は、イベント名からそのイベントの申込者の一覧へ（参加者の答えや連絡先を見ながら返事できる）
              href={org ? `/organizer/events/${eventId}/answers` : `/events/${eventId}`}
              className="ms-ctx-ev"
              style={{ display: "block", fontSize: 12, color: "#3f6250", fontWeight: 600, marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", textDecoration: "none" }}
            >
              {""}
              {eventTitle ?? "イベント"}
              {org ? "　申込者を見る ›" : " ›"}
            </Link>
          ) : conversationKind === "follow_dm" ? null : (
            <div className="ms-ctx-ev" style={{ fontSize: 12, color: C.t3, marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {eventTitle ?? "イベント"}
            </div>
          )}
        </div>
        {counterpartUserId ? (
          <ModerationMenu
            targetType="user"
            targetId={counterpartUserId}
            authorId={counterpartUserId}
            authorName={name}
            viewerId={currentUserId}
            className="shrink-0"
            iconClassName="h-5 w-5"
          />
        ) : null}
      </div>

      {/* Messages */}
      <div className="ms-msgs-scroll" style={{ flex: 1, overflowY: "auto", padding: "12px 14px 20px", display: "flex", flexDirection: "column", background: "#f7f6f2" }}>
        {eventId && !loading && !org ? (
          <div style={{ margin: "4px auto 14px", maxWidth: 360, width: "100%", borderRadius: 16, border: "1px solid #e6dcc0", background: "#fbf7ec", padding: "12px 14px", textAlign: "center" }}>
            <p style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: "0.18em", color: "#a3812f" }}>この会話のイベント</p>
            <p style={{ fontSize: 14, fontWeight: 700, color: C.t1, marginTop: 2, lineHeight: 1.45 }}>{eventTitle ?? "イベント"}</p>
            <Link
              href={`/events/${eventId}`}
              style={{ display: "inline-block", marginTop: 8, fontSize: 12.5, fontWeight: 700, color: "#173f2c", textDecoration: "none" }}
            >
              イベントを見る ›
            </Link>
          </div>
        ) : null}
        {error && (
          <div style={{ borderRadius: 12, background: "#fef2f2", padding: "8px 12px", fontSize: 13, color: "#b91c1c" }}>{error}</div>
        )}
        {loading && messages.length === 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6, paddingTop: 8 }}>
            {[72, 54, 64].map((w, i) => (
              <div key={i} style={{ height: 36, width: `${w}%`, borderRadius: 20, background: C.input, alignSelf: i % 2 === 0 ? "flex-end" : "flex-start" }} />
            ))}
          </div>
        )}
        {!loading && !error && messages.length === 0 && (
          <div style={{ padding: "48px 16px", textAlign: "center" }}>
            <p style={{ fontSize: 14, fontWeight: 600, color: C.t1 }}>
              {myRole === "organizer" ? "メッセージを送ってみましょう" : "主催者にメッセージを送れます"}
            </p>
            <p style={{ fontSize: 13, color: C.t3, marginTop: 6, lineHeight: 1.6 }}>
              {myRole === "organizer" ? "当日の案内や確認に使えます" : "イベントについての質問や相談ができます"}
            </p>
          </div>
        )}

        {items.map((item, idx) => {
          if (item.type === "date") {
            return (
              <div key={`date-${idx}`} style={{ textAlign: "center", margin: "18px 0 12px" }}>
                <span style={{ fontSize: 11.5, color: C.t2, fontWeight: 600, background: "#ebe8df", borderRadius: 999, padding: "3px 10px" }}>{item.label}</span>
              </div>
            );
          }
          const { msg, isOwn, isFirst, isLast, showTime } = item;
          return (
            <div
              key={msg.id}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: isOwn ? "flex-end" : "flex-start",
                maxWidth: "78%",
                alignSelf: isOwn ? "flex-end" : "flex-start",
                marginTop: isFirst ? 8 : 2,
                marginBottom: showTime ? 2 : 0,
              }}
            >
              <div
                className="ms-bubble"
                style={{
                  padding: "8px 14px",
                  fontSize: 15,
                  lineHeight: 1.45,
                  wordBreak: "break-word",
                  borderRadius: bubbleRadius(isOwn, isFirst, isLast),
                  background: isOwn ? OWN : "#ffffff",
                  color: isOwn ? "white" : C.t1,
                  ...(!isOwn ? { boxShadow: "0 0 0 1px #ebe7dc" } : {}),
                  ...(msg.image_path ? { padding: 0, overflow: "hidden", background: "transparent" } : {}),
                }}
              >
                {msg.image_path ? (
                  <ChatPhoto
                    url={msg.image_url ?? null}
                    caption={msg.content && msg.content !== PHOTO_ONLY_TEXT ? msg.content : null}
                    isOwn={isOwn}
                    onOpen={setViewingPhoto}
                  />
                ) : (
                  msg.content
                )}
              </div>
              {(showTime || msg.id === lastReadOwnId) && (
                <span className="ms-mtime" style={{ fontSize: 11, color: C.t3, marginTop: 4, padding: "0 4px" }}>
                  {msg.id === lastReadOwnId ? (
                    <span style={{ color: "#3f6250", fontWeight: 600, marginRight: showTime ? 6 : 0 }}>既読</span>
                  ) : null}
                  {showTime ? formatTime(msg.created_at) : null}
                </span>
              )}
            </div>
          );
        })}
        {pending.map((p) => (
          <div
            key={p.tempId}
            style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", maxWidth: "78%", alignSelf: "flex-end", marginTop: 8 }}
          >
            <div
              className="ms-bubble"
              style={{
                padding: "8px 14px",
                fontSize: 15,
                lineHeight: 1.45,
                wordBreak: "break-word",
                borderRadius: BUBBLE_R,
                background: p.status === "failed" ? "#fde8e8" : OWN,
                color: p.status === "failed" ? "#9b1c1c" : "white",
                opacity: p.status === "sending" ? 0.6 : 1,
                ...(p.previewUrl ? { padding: 0, overflow: "hidden", background: "transparent" } : {}),
              }}
            >
              {p.previewUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- 手元の写真（blob:）をそのまま出す
                <img src={p.previewUrl} alt="送っている写真" style={{ display: "block", maxWidth: 240, maxHeight: 320, borderRadius: BUBBLE_R, objectFit: "cover" }} />
              ) : (
                p.content
              )}
            </div>
            {p.status === "sending" ? (
              <span style={{ fontSize: 11, color: C.t3, marginTop: 4, padding: "0 4px" }}>送信中…</span>
            ) : (
              <span style={{ fontSize: 11, color: "#b91c1c", marginTop: 4, padding: "0 4px", display: "flex", gap: 8 }}>
                送れませんでした
                <button
                  type="button"
                  onClick={() => void (p.photo ? sendPhoto(p.photo, p.tempId) : sendText(p.content, p.tempId))}
                  style={{ border: "none", background: "none", padding: 0, color: C.green, fontWeight: 700, fontSize: 11, cursor: "pointer" }}
                >
                  もう一度送る
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (p.previewUrl) URL.revokeObjectURL(p.previewUrl);
                    setPending((prev) => prev.filter((x) => x.tempId !== p.tempId));
                  }}
                  style={{ border: "none", background: "none", padding: 0, color: C.t3, fontSize: 11, cursor: "pointer" }}
                >
                  消す
                </button>
              </span>
            )}
          </div>
        ))}
        <div ref={bottomRef} style={{ height: 8, flexShrink: 0 }} />
      </div>

      {/* 選んだ写真（送信ボタンを押すまで送らない） */}
      {staged.length > 0 ? (
        <div style={{ display: "flex", gap: 8, padding: "8px 12px 0", overflowX: "auto", flexShrink: 0, background: C.surface }}>
          {staged.map((s) => (
            <div key={s.id} style={{ position: "relative", flexShrink: 0 }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- 手元の写真（blob:）をそのまま出す */}
              <img src={s.previewUrl} alt="送る写真" style={{ width: 72, height: 72, borderRadius: 12, objectFit: "cover", display: "block", background: C.input }} />
              <button
                type="button"
                onClick={() => removeStaged(s.id)}
                aria-label="この写真をやめる"
                style={{ position: "absolute", top: -6, right: -6, width: 24, height: 24, borderRadius: "50%", border: "2px solid white", background: "#19170f", color: "white", fontSize: 14, lineHeight: "18px", cursor: "pointer", padding: 0 }}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      ) : null}

      {/* よく使う返事（入力が空のとき）。主催者と利用者で中身を変える */}
      {!content && staged.length === 0 && messages.length > 0 ? (
        <div className="scrollbar-hide" style={{ display: "flex", gap: 6, padding: "8px 12px 0", overflowX: "auto", flexShrink: 0, background: C.surface, borderTop: "1px solid #f0ede4" }}>
          {(org ? QUICK_REPLIES : MEMBER_QUICK_REPLIES).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setContent(t);
                window.setTimeout(() => inputRef.current?.focus(), 0);
              }}
              style={{ flexShrink: 0, border: "1px solid #e1d6b4", background: "#fffdf7", color: "#173f2c", borderRadius: 999, padding: "6px 12px", fontSize: 12.5, fontWeight: 600, whiteSpace: "nowrap", cursor: "pointer" }}
            >
              {t}
            </button>
          ))}
        </div>
      ) : null}

      {/* Input */}
      <div
        style={{
          padding: "8px 10px calc(10px + env(safe-area-inset-bottom, 0px))",
          background: C.surface,
          display: "flex",
          alignItems: "flex-end",
          gap: 8,
          flexShrink: 0,
        }}
      >
        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handlePickPhoto}
          style={{ display: "none" }}
        />
        <button
          type="button"
          onClick={() => photoInputRef.current?.click()}
          disabled={staged.length >= STAGED_MAX}
          aria-label="写真を選ぶ"
          style={{
            width: 44,
            height: 44,
            borderRadius: "50%",
            border: "none",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            flexShrink: 0,
            background: "transparent",
            color: C.t2,
            opacity: staged.length >= STAGED_MAX ? 0.35 : 1,
          }}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" style={{ width: 24, height: 24, strokeWidth: 1.8 }} aria-hidden>
            <rect x="3" y="5" width="18" height="14" rx="3" />
            <circle cx="9" cy="10" r="1.6" />
            <path d="M21 16l-5-5-8 8" />
          </svg>
        </button>
        <div
          className="ms-input-wrap"
          style={{
            flex: 1,
            background: C.input,
            borderRadius: 22,
            padding: "11px 16px",
            display: "flex",
            alignItems: "center",
            minHeight: 44,
          }}
        >
          <textarea
            ref={inputRef}
            value={content}
            onChange={(e) => {
              setContent(e.target.value);
              if (error) setError(null);
              resizeComposer(e.currentTarget);
            }}
            onKeyDown={handleKeyDown}
            placeholder="メッセージ…"
            rows={1}
            enterKeyHint="send"
            inputMode="text"
            autoComplete="off"
            style={{
              flex: 1,
              border: "none",
              outline: "none",
              background: "transparent",
              // 16px より小さいと iPhone で入力するときに画面が拡大される
              fontSize: 16,
              fontFamily: "inherit",
              color: C.t1,
              resize: "none",
              height: LINE_H,
              minHeight: LINE_H,
              maxHeight: INPUT_MAX_H,
              overflowY: "auto",
              lineHeight: `${LINE_H}px`,
            }}
          />
        </div>
        <button
          type="button"
          onClick={handleSend}
          disabled={!canSend}
          className="ms-send-btn"
          aria-label="送信"
          style={{
            width: 44,
            height: 44,
            borderRadius: "50%",
            border: "none",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: canSend ? "pointer" : "default",
            flexShrink: 0,
            background: OWN,
            opacity: canSend ? 1 : 0.35,
            transition: "opacity .15s",
          }}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" style={{ width: 16, height: 16, strokeWidth: 2.4, color: "white" }}>
            <line x1="22" y1="2" x2="11" y2="13" />
            <polygon points="22 2 15 22 11 13 2 9 22 2" />
          </svg>
        </button>
      </div>
      {viewingPhoto ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="写真"
          onClick={() => setViewingPhoto(null)}
          style={{ position: "fixed", inset: 0, zIndex: 100, background: "rgba(0,0,0,0.92)", display: "flex", alignItems: "center", justifyContent: "center", padding: "env(safe-area-inset-top,0px) 0 env(safe-area-inset-bottom,0px)" }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- 期限つき URL をそのまま出す */}
          <img src={viewingPhoto} alt="写真" style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} />
          <button
            type="button"
            onClick={() => setViewingPhoto(null)}
            aria-label="閉じる"
            style={{ position: "absolute", top: "calc(12px + env(safe-area-inset-top,0px))", right: 12, width: 40, height: 40, borderRadius: "50%", border: "none", background: "rgba(255,255,255,0.16)", color: "white", fontSize: 22, cursor: "pointer" }}
          >
            ×
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** 写真の吹き出し。URL がまだないとき（期限切れ・読みこみ前）は灰色の箱を出す */
function ChatPhoto({
  url,
  caption,
  isOwn,
  onOpen,
}: {
  url: string | null;
  caption: string | null;
  isOwn: boolean;
  onOpen: (url: string) => void;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: isOwn ? "flex-end" : "flex-start", gap: 4 }}>
      {url ? (
        <button
          type="button"
          onClick={() => onOpen(url)}
          aria-label="写真を大きく見る"
          style={{ border: "none", padding: 0, background: "none", cursor: "zoom-in", display: "block" }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- 期限つき URL をそのまま出す */}
          <img src={url} alt="送られた写真" loading="lazy" style={{ display: "block", maxWidth: 240, maxHeight: 320, borderRadius: BUBBLE_R, objectFit: "cover", background: "#efefef" }} />
        </button>
      ) : (
        <div style={{ width: 200, height: 150, borderRadius: BUBBLE_R, background: "#efefef", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, color: "#8e8e8e" }}>
          写真を読みこめませんでした
        </div>
      )}
      {caption ? (
        <span style={{ padding: "8px 14px", borderRadius: BUBBLE_R, background: isOwn ? "#173f2c" : "#ffffff", boxShadow: isOwn ? undefined : "0 0 0 1px #ebe7dc", color: isOwn ? "white" : "#19170f" }}>
          {caption}
        </span>
      ) : null}
    </div>
  );
}
