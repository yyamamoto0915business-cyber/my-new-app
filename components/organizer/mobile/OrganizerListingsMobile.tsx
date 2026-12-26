"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  ChevronRight,
  Plus,
  Search,
  ChevronDown,
  ExternalLink,
  LayoutGrid,
  MoreHorizontal,
  PenLine,
  X,
  Trash2,
  Users,
  Copy,
  CircleStop,
  type LucideIcon,
  Archive,
  ArrowLeft,
  Eye,
  EyeOff,
  Send,
} from "lucide-react";
import type { DashboardEvent, DashboardResponse } from "@/app/api/organizer/dashboard/route";
import type { RecruitmentDashboardResponse } from "@/app/api/organizer/recruitments-dashboard/route";
import type { StoreRecord } from "@/lib/stores/types";
import { EventThumbnail } from "@/components/event-thumbnail";
import { cn } from "@/lib/utils";
import { ORG_SERIF, OrgEyebrow } from "@/components/organizer/mobile/organizer-theme";
import { EventDateTile, eventTiming, todayJst } from "@/components/organizer/mobile/event-date";
import { LISTING_KIND_META, type ListingKind } from "@/components/organizer/mobile/listing-kinds";
import { genreLabel } from "@/components/organizer/stores/StoreGenrePicker";
import type { OrganizerGame } from "@/lib/organizer/games";

/** 掲載の種類（ゲームも、ほかの掲載と同じ一覧で管理する） */
type Kind = ListingKind;
type Status = "public" | "draft" | "ended";
type Tab = "all" | Status;

type Listing = {
  id: string;
  kind: Kind;
  title: string;
  imageUrl: string | null;
  status: Status;
  /** 状態の表示（終了・非公開・締切など、種類ごとの言い方） */
  statusLabel: string;
  /** 種類・日付・場所など */
  sub: string;
  /** 申込数など、実データのある数だけ */
  metric: string | null;
  href: string;
  /** 公開中のときに見られる、利用者側のページ */
  publicHref: string;
  /** イベントだけ：日付（左の日付のカレンダーと「あと◯日」）と、押したときに出す操作のシートの対象 */
  event?: { id: string; date: string; endDate: string | null; status: DashboardEvent["status"] };
  /** イベント以外で期限のあるもの（募集・ゲーム）の最後の日（YYYY-MM-DD）。過ぎたら「終わったもの」へ */
  lastDay?: string | null;
  /** ボランティア募集：承認を待っている応募の数 */
  pending?: number;
};

/** 種類ごとの色（写真がないときのアイコンの丸と、種類の文字に使う） */
const KIND_META = LISTING_KIND_META;
/** 種類のタイルに出す短い名前（3つ並べても切れないように） */
const TILE_LABEL: Record<string, string> = {};

const TABS: { id: Tab; label: string }[] = [
  { id: "all", label: "すべて" },
  { id: "public", label: "公開中" },
  { id: "draft", label: "下書き" },
  { id: "ended", label: "終了" },
];

const STATUS_ORDER: Record<Status, number> = { public: 0, draft: 1, ended: 2 };

const WEEKDAY_JA = ["日", "月", "火", "水", "木", "金", "土"] as const;

/** 2026-10-27 → 10/27（火） */
function shortDate(ymd: string | null | undefined): string | null {
  if (!ymd) return null;
  const day = ymd.slice(0, 10);
  const [, m, d] = day.split("-").map(Number);
  if (!m || !d) return null;
  const wd = new Date(`${day}T12:00:00+09:00`).getUTCDay();
  return `${m}/${d}（${WEEKDAY_JA[wd]}）`;
}

function joinSub(...parts: (string | null | undefined)[]): string {
  return parts.filter(Boolean).join("・");
}

async function getJson<T>(url: string, signal: AbortSignal): Promise<T | null> {
  try {
    const res = await fetch(url, { signal, cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function isArchivedEvent(e: DashboardEvent): boolean {
  return e.visibilityStatus === "archived";
}

/** イベント → 一覧の行（アーカイブしたものは別に分けるので、呼ぶ側で絞る） */
function fromEvents(events: DashboardEvent[]): Listing[] {
  return events.map((e) => {
    const status: Status = e.status === "public" ? "public" : e.status === "draft" ? "draft" : "ended";
    return {
      id: `event-${e.id}`,
      kind: "event",
      title: e.title,
      imageUrl: e.imageUrl ?? null,
      status,
      statusLabel: e.status === "archived" ? "非公開" : status === "ended" ? "終了" : "",
      sub: joinSub("イベント", shortDate(e.date)),
      metric: `申込 ${e.applicationCount}件`,
      href: `/organizer/events/${e.id}`,
      publicHref: `/events/${e.id}`,
      event: { id: e.id, date: e.date, endDate: e.endDate ?? null, status: e.status },
    };
  });
}

function fromStores(stores: StoreRecord[] | null): Listing[] {
  return (stores ?? []).map((s) => {
    const kitchen = s.kind === "kitchen_car";
    const home = kitchen ? null : genreLabel(s.genre, s.genreSub);
    const status: Status = s.status === "public" ? "public" : s.status === "draft" ? "draft" : "ended";
    return {
      id: `store-${s.id}`,
      kind: kitchen ? "kitchen" : "store",
      title: s.name,
      imageUrl: s.coverImageUrl || s.galleryImages[0] || null,
      status,
      statusLabel: status === "ended" ? "非公開" : "",
      // お店はホームのどのタブに出ているかを先に（選んでいなければカテゴリだけ）
      sub: joinSub(kitchen ? "キッチンカー" : (home ?? "お店・教室"), home && s.category && home.includes(s.category) ? null : s.category, s.address?.split(/[\s　]/)[0]),
      metric: null,
      href: kitchen ? `/organizer/kitchen-cars/${s.id}` : `/organizer/stores/${s.id}`,
      publicHref: kitchen ? `/kitchen-cars/${s.id}` : `/stores/${s.id}`,
    };
  });
}

function fromRecruitments(data: RecruitmentDashboardResponse | null): Listing[] {
  return (data?.recruitments ?? []).map((r) => {
    const status: Status = r.status === "public" ? "public" : r.status === "draft" ? "draft" : "ended";
    return {
      id: `recruitment-${r.id}`,
      kind: "volunteer",
      title: r.title,
      imageUrl: r.image_url || r.gallery_images?.[0] || null,
      status,
      statusLabel: status === "ended" ? "締切" : "",
      sub: joinSub(r.type === "vendor" ? "出店者募集" : "ボランティア募集", shortDate(r.start_at)),
      lastDay: (r.end_at ?? r.start_at ?? null)?.slice(0, 10) ?? null,
      metric: `応募 ${r.applicationCount}件`,
      pending: r.pendingCount ?? 0,
      href: `/organizer/recruitments/${r.id}`,
      publicHref: r.type === "vendor" ? `/volunteer/${r.id}` : `/recruitments/${r.id}`,
    };
  });
}

function fromGames(games: OrganizerGame[] | null): Listing[] {
  return (games ?? []).map((g) => {
    const status: Status = g.status === "published" ? "public" : g.status === "draft" ? "draft" : "ended";
    return {
      id: `game-${g.id}`,
      kind: "game",
      title: g.name,
      imageUrl: null,
      status,
      statusLabel: status === "ended" ? "終了" : "",
      // 期間は「11/11（水）〜12/20（日）」（前は始まりの日だけで、いつまでか分からなかった）
      sub: joinSub(
        "まち歩き",
        g.typeLabel,
        g.startsAt || g.endsAt
          ? `${g.startsAt ? shortDate(g.startsAt.slice(0, 10)) ?? "" : ""}〜${g.endsAt ? shortDate(g.endsAt.slice(0, 10)) ?? "" : ""}`
          : null
      ),
      lastDay: g.endsAt ? g.endsAt.slice(0, 10) : null,
      metric: g.eventTitle ? `${g.eventTitle}で使う` : null,
      href: `/organizer/games/${g.id}`,
      publicHref: g.joinPath || `/organizer/games/${g.id}`,
    };
  });
}

const STATUS_STYLE: Record<Status, string> = {
  public: "bg-[#e3f2e7] text-[#1f7a4a]",
  draft: "bg-[#fdf1d8] text-[#a26a10]",
  ended: "bg-[#eef0ec] text-[#6b776f]",
};

function statusText(item: Listing): string {
  return item.status === "public" ? "公開中" : item.status === "draft" ? "下書き" : item.statusLabel || "終了";
}

/**
 * 1件ぶんの行（低くして1画面に多く並べる）。行全体は編集へのリンク。
 * イベントは左を日付のカレンダーにし、2行目に「あと◯日」。ポイントは右の小さな丸いボタン（リンクの入れ子にしないよう上に重ねる）。
 * 状態の札は2行目の頭に置いて、題名の左端をそろえる。
 */
function ListingRow({
  item,
  today,
  onMore,
  showKind = false,
}: {
  item: Listing;
  today: string;
  /** 種類が混ざるまとまり（終わったもの）では、行に種類の名前を出す */
  showKind?: boolean;
  /** イベント以外：右の「…」で、編集・公開ページのメニューを出す */
  onMore?: (item: Listing) => void;
}) {
  const { label: kindLabel, Icon, color, bg } = KIND_META[item.kind];
  const sub = item.sub.startsWith(kindLabel) ? item.sub.slice(kindLabel.length).replace(/^・/, "") : item.sub;
  const timing = item.event ? eventTiming(today, item.event.date, item.event.endDate) : null;
  /** 募集・ゲームで期間が過ぎたもの（公開中のままでも「期間終了」と出す） */
  const expired = !item.event && Boolean(item.lastDay && item.lastDay < today);
  const dim = (timing?.past ?? false) || item.status === "ended" || expired;
  const body = (
    <>
        {item.event && timing ? (
          <EventDateTile date={item.event.date} status={item.event.status} past={timing.past} />
        ) : (
          <span
            className="relative h-[52px] w-[52px] shrink-0 overflow-hidden rounded-[14px] ring-1 ring-inset ring-black/[0.04]"
            style={item.imageUrl ? undefined : { background: bg, color }}
          >
            {item.imageUrl ? (
              <EventThumbnail imageUrl={item.imageUrl} alt="" rounded="none" fill placeholderSize="icon" />
            ) : (
              <span className="flex h-full w-full items-center justify-center">
                <Icon className="h-5 w-5" aria-hidden />
              </span>
            )}
          </span>
        )}
        <span className="min-w-0 flex-1">
          {/* palt：「【」などの左の空きを詰めて、題名の左端をそろえる */}
          <span
            className={cn(
              "block truncate text-[14.5px] font-semibold [font-feature-settings:'palt']",
              dim ? "text-[#7b877f]" : "text-[#163828]"
            )}
          >
            {item.title}
          </span>
          <span className="mt-[3px] flex items-center gap-1.5 text-[12px] text-[#7b877f]">
            <span className={cn("shrink-0 rounded-full px-1.5 py-px text-[10px] font-bold", STATUS_STYLE[expired ? "ended" : item.status])}>
              {expired ? "期間終了" : statusText(item)}
            </span>
            {item.pending ? (
              <span className="shrink-0 rounded-full bg-[#fbe7dc] px-1.5 py-px text-[10px] font-bold text-[#b04c22]">
                承認待ち {item.pending}
              </span>
            ) : null}
            <span className="min-w-0 truncate">
              {showKind ? (
                <span className="font-bold" style={{ color }}>
                  {kindLabel}・
                </span>
              ) : null}
              {item.event ? (
                <>
                  {timing?.multiDay ? `〜${timing.endLabel}・` : ""}
                  {item.metric}
                  {timing ? <span className={cn("font-bold", timing.tag.textClassName)}>・{timing.tag.label}</span> : null}
                </>
              ) : (
                // 種類は見出し（または上の種類の名前）で分かるので、ここには書かない
                <>
                  {[sub, item.metric].filter(Boolean).join("・")}

                </>
              )}
            </span>
          </span>
        </span>
      {item.event || !onMore ? <ChevronRight className="h-4 w-4 shrink-0 text-[#a3ada6]" aria-hidden /> : null}
    </>
  );
  const rowClass = "flex w-full items-center gap-3 px-3.5 py-3 text-left transition hover:bg-[#fffaf0] active:bg-[#fbf3df]";
  // イベントは、押すとイベントの管理の画面（公開・申し込み・当日の受付・スタッフ募集など）へ。ほかは編集の画面へ
  if (item.event) {
    return (
      <Link href={`/organizer/events/${item.event.id}/manage`} className={rowClass}>
        {body}
      </Link>
    );
  }
  if (!onMore) {
    return (
      <Link href={item.href} className={rowClass}>
        {body}
      </Link>
    );
  }
  return (
    <div className="relative">
      <Link href={item.href} className={cn(rowClass, "pr-[52px]")}>
        {body}
      </Link>
      <button
        type="button"
        onClick={() => onMore(item)}
        aria-label={`${item.title}のメニュー`}
        className="absolute right-1.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-[#8a958d] active:bg-[#eef3ef]"
      >
        <MoreHorizontal className="h-5 w-5" aria-hidden />
      </button>
    </div>
  );
}

/** お店・キッチンカー・募集の行の「…」から出すメニュー（下から出る）。イベントは行を押すとイベントの管理の画面 */
function ListingMenu({ item, onClose, onDeleted }: { item: Listing | null; onClose: () => void; onDeleted: () => void }) {
  const [deleting, setDeleting] = useState(false);
  /** 下書きのゲームは、ここから消せる（下書きがたまっても一覧をすっきりさせる） */
  // 下書きのお店・キッチンカーも消せる（作りかけのテストなどがたまらないように）。公開したものは非公開にする
  const canDelete = (item?.kind === "game" || item?.kind === "store" || item?.kind === "kitchen") && item.status === "draft";
  const handleCloseRecruitment = async () => {
    if (!item || deleting) return;
    if (!window.confirm(`「${item.title}」の募集を終了しますか？`)) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/recruitments/${item.id.replace(/^recruitment-/, "")}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "closed" }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        window.alert(json.error ?? "終了に失敗しました");
        return;
      }
      onClose();
      onDeleted();
    } finally {
      setDeleting(false);
    }
  };
  const handlePublishRecruitment = async () => {
    if (!item || deleting) return;
    if (!window.confirm(`「${item.title}」を公開しますか？まちの情報に載り、申し込みを受け付けます。`)) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/recruitments/${item.id.replace(/^recruitment-/, "")}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "public" }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        window.alert(json.error ?? "公開に失敗しました");
        return;
      }
      onClose();
      onDeleted();
    } finally {
      setDeleting(false);
    }
  };
  /** お店・キッチンカー：公開中なら非公開に、非公開ならもう一度公開に（ページとリンクはそのまま残る） */
  const isStoreItem = item?.kind === "store" || item?.kind === "kitchen";
  const storeHidden = isStoreItem && item?.status === "ended";
  const handleStoreVisibility = async () => {
    if (!item || deleting) return;
    const next = item.status === "public" ? "private" : "public";
    if (next === "private" && !window.confirm(`「${item.title}」を非公開にしますか？利用者には見えなくなります。あとでもう一度公開できます。`)) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/organizer/stores/${item.id.replace(/^store-/, "")}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        window.alert(json.error ?? (next === "private" ? "非公開にできませんでした" : "公開できませんでした"));
        return;
      }
      onClose();
      onDeleted();
    } finally {
      setDeleting(false);
    }
  };
  const handleDelete = async () => {
    if (!item || deleting) return;
    if (!window.confirm(`「${item.title}」を削除しますか？元に戻せません。`)) return;
    setDeleting(true);
    try {
      const url =
        item.kind === "game"
          ? `/api/organizer/games/${item.id.replace(/^game-/, "")}`
          : `/api/organizer/stores/${item.id.replace(/^store-/, "")}`;
      const res = await fetch(url, { method: "DELETE" });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        window.alert(json.error ?? "削除に失敗しました");
        return;
      }
      onClose();
      onDeleted();
    } finally {
      setDeleting(false);
    }
  };
  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [item, onClose]);
  if (!item || typeof document === "undefined") return null;
  const volunteer = item.kind === "volunteer";
  const recruitmentId = volunteer ? item.id.replace(/^recruitment-/, "") : "";
  const actions: { href: string; label: string; sub: string; Icon: LucideIcon; tone: string; external?: boolean }[] = [
    // ボランティア募集：前の「募集の管理」画面にあった操作をここにまとめる（スマホでは掲載管理が入口）
    ...(volunteer
      ? [
          { href: item.href, label: "応募者を見る", sub: item.pending ? `承認待ち ${item.pending}件` : "応募の確認・承認", Icon: Users, tone: "bg-[#fbe9f0] text-[#c0507a]" },
          { href: `/organizer/recruitments/new?editId=${recruitmentId}`, label: "編集する", sub: "内容・日時・応募フォーム", Icon: PenLine, tone: "bg-[#eaf4ed] text-[#1f6a42]" },
          { href: `/organizer/recruitments/new?copyFrom=${recruitmentId}`, label: "複製して新しく作る", sub: "同じ内容から次の募集を作る", Icon: Copy, tone: "bg-[#fbf3e1] text-[#a3812f]" },
        ]
      : [{ href: item.href, label: "編集する", sub: "内容・写真・公開の設定", Icon: PenLine, tone: "bg-[#eaf4ed] text-[#1f6a42]" }]),
    ...(item.status === "public"
      ? [{ href: item.publicHref, label: "公開ページを見る", sub: "利用者に見えている画面", Icon: ExternalLink, tone: "bg-[#eef1f5] text-[#3d5a80]", external: true }]
      : volunteer
        ? [{ href: `/volunteer/${recruitmentId}`, label: "見た目を確かめる", sub: "公開したときのページ（今はあなただけに見えます）", Icon: Eye, tone: "bg-[#eef1f5] text-[#3d5a80]", external: true }]
        : []),
  ];
  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-end justify-center bg-black/35 min-[900px]:items-center min-[900px]:p-6" role="dialog" aria-modal="true" aria-label={`${item.title}のメニュー`} onClick={onClose}>
      <div
        className="w-full max-w-lg rounded-t-[22px] bg-[#fbfcf9] px-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))] pt-2.5 min-[900px]:max-w-[460px] min-[900px]:rounded-[22px] min-[900px]:pb-4 min-[900px]:pt-3 min-[900px]:shadow-[0_24px_60px_rgba(14,42,29,0.25)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-[#d5dbd6] min-[900px]:hidden" aria-hidden />
        <div className="mb-2 flex items-start gap-2">
          <p className="min-w-0 flex-1 pt-2 text-[15px] font-bold leading-snug text-[#163828] [font-feature-settings:'palt']">{item.title}</p>
          <button type="button" onClick={onClose} aria-label="閉じる" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#5f6d64]">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        {volunteer && item.status === "draft" ? (
          <button
            type="button"
            onClick={() => void handlePublishRecruitment()}
            disabled={deleting}
            className="mb-2 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-[16px] border-[1.5px] border-[#d9bc6e] bg-gradient-to-b from-[#245a3e] to-[#173f2c] text-[14.5px] font-bold text-[#f6ebc8] shadow-[0_4px_12px_rgba(14,42,29,0.18)] disabled:opacity-60"
          >
            <Send className="h-4 w-4" aria-hidden />
            {deleting ? "公開しています…" : "この募集を公開する"}
          </button>
        ) : null}
        <ul className="divide-y divide-[#eef1ec] overflow-hidden rounded-[16px] border border-[#ebeee8] bg-white">
          {actions.map((a) => (
            <li key={a.label}>
              <Link
                href={a.href}
                onClick={onClose}
                {...(a.external ? { target: "_blank", rel: "noopener" } : {})}
                className="flex min-h-[56px] items-center gap-3 px-3.5 py-2.5 active:bg-[#f6f9f5]"
              >
                <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full", a.tone)}>
                  <a.Icon className="h-[18px] w-[18px]" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14.5px] font-bold text-[#163828]">{a.label}</span>
                  <span className="block text-[11.5px] text-[#7b877f]">{a.sub}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {volunteer && item.status === "public" ? (
          <button
            type="button"
            onClick={() => void handleCloseRecruitment()}
            disabled={deleting}
            className="mt-2 flex min-h-[52px] w-full items-center gap-3 rounded-[16px] border border-[#ebeee8] bg-white px-3.5 text-left active:bg-[#f6f9f5] disabled:opacity-50"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#eef0ec] text-[#5f6d64]" aria-hidden>
              <CircleStop className="h-[18px] w-[18px]" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14.5px] font-bold text-[#163828]">{deleting ? "終了しています…" : "募集を終了する"}</span>
              <span className="block text-[11.5px] text-[#7b877f]">新しい応募を受け付けなくなります</span>
            </span>
          </button>
        ) : null}
        {isStoreItem && (item.status === "public" || storeHidden) ? (
          <button
            type="button"
            onClick={() => void handleStoreVisibility()}
            disabled={deleting}
            className="mt-2 flex min-h-[52px] w-full items-center gap-3 rounded-[16px] border border-[#ebeee8] bg-white px-3.5 text-left active:bg-[#f6f9f5] disabled:opacity-50"
          >
            <span
              className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full", storeHidden ? "bg-[#eaf4ed] text-[#1f6a42]" : "bg-[#eef0ec] text-[#5f6d64]")}
              aria-hidden
            >
              {storeHidden ? <Eye className="h-[18px] w-[18px]" /> : <EyeOff className="h-[18px] w-[18px]" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14.5px] font-bold text-[#163828]">
                {deleting ? "変えています…" : storeHidden ? "もう一度公開する" : "非公開にする"}
              </span>
              <span className="block text-[11.5px] text-[#7b877f]">
                {storeHidden ? "利用者のホームや検索に、また出るようになります" : "利用者には見えなくなります。あとで戻せます"}
              </span>
            </span>
          </button>
        ) : null}
        {canDelete ? (
          <button
            type="button"
            onClick={() => void handleDelete()}
            disabled={deleting}
            className="mt-2 flex min-h-[52px] w-full items-center gap-3 rounded-[16px] border border-[#f3d6cc] bg-white px-3.5 text-left active:bg-[#fff7f2] disabled:opacity-50"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#fde9e3] text-[#b5482a]" aria-hidden>
              <Trash2 className="h-[18px] w-[18px]" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14.5px] font-bold text-[#a8481c]">{deleting ? "削除しています…" : "下書きを削除する"}</span>
              <span className="block text-[11.5px] text-[#7b877f]">元に戻せません</span>
            </span>
          </button>
        ) : null}
      </div>
    </div>,
    document.body
  );
}

/**
 * 一覧のまとまり。どれがどの種類か分かるよう、種類ごとに分ける：
 * イベント（開催中・これから）／お店／キッチンカー／ボランティア募集／終わったもの（種類が混ざるので行に種類を出す）
 */
type GroupId = "upcoming" | "store" | "volunteer" | "game" | "ended";
// 期限のあるもの（イベント・ボランティア募集・ゲーム）→ ずっと載せるもの（お店・キッチンカー）→ 終わったもの
// お店・教室とキッチンカーは、新しく掲載と同じく「ずっと載せる」1つにまとめる（2026-12-26）
const GROUP_ORDER: GroupId[] = ["upcoming", "volunteer", "game", "store", "ended"];
/** note：見出しの横の札。期限があるか（いつまで載るか）が一目で分かるように */
const GROUP_META: Record<GroupId, { title: string; en: string; kind: Kind | null; note: string | null; always?: boolean }> = {
  upcoming: { title: "イベント", en: "EVENTS", kind: "event", note: "開催日まで" },
  volunteer: { title: "募集（スタッフ・出店者）", en: "RECRUIT", kind: "volunteer", note: "締切まで" },
  store: { title: "お店・教室", en: "ALWAYS", kind: "store", note: "期限なし・ずっと掲載", always: true },
  game: { title: "まち歩き（ゲーム）", en: "TOWN WALK", kind: "game", note: "開催期間まで" },
  ended: { title: "終わったもの", en: "ARCHIVE", kind: null, note: null },
};

function groupOf(item: Listing, today: string): GroupId {
  // お店・キッチンカーは期限なしでずっと載せるもの。非公開にしても「終わったもの」には入れない
  if (item.kind === "store" || item.kind === "kitchen") return "store";
  if (item.status === "ended") return "ended";
  if (item.event) return (item.event.endDate ?? item.event.date).slice(0, 10) < today ? "ended" : "upcoming";
  // 募集・ゲームも、期間が過ぎたら「終わったもの」へ（前は公開中のまま上に残っていた）
  if (item.lastDay && item.lastDay < today) return "ended";
  return item.kind === "event" ? "upcoming" : item.kind;
}

const SERIF = ORG_SERIF;

/** 上の種類の切り替え。お店・教室はキッチンカーも含める（新しく掲載の「ずっと載せる」と同じまとまり） */
type FilterKind = "all" | "event" | "store" | "volunteer" | "game";
const FILTER_KINDS: FilterKind[] = ["all", "event", "store", "volunteer", "game"];
function matchKind(i: Listing, k: FilterKind): boolean {
  if (k === "all") return true;
  if (k === "store") return i.kind === "store" || i.kind === "kitchen";
  return i.kind === k;
}

/** 種類ごとの管理画面（申込者の確認・CSV など、一覧より細かい操作はここから） */

/** 主催者：掲載管理（スマホ、見本「02_掲載管理」）。種類をまたいで1つの一覧にする */
export function OrganizerListingsMobile() {
  const [items, setItems] = useState<Listing[] | null>(null);
  const [tab, setTab] = useState<Tab>("all");
  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<FilterKind>("all");
  const [searchOpen, setSearchOpen] = useState(false);
  /** お店・募集の行の「…」で開いているもの */
  const [menuItem, setMenuItem] = useState<Listing | null>(null);
  const closeMenu = useCallback(() => setMenuItem(null), []);
  /** 「終わったもの」を開いているか（ふだんはたたむ） */
  const [endedOpen, setEndedOpen] = useState(false);
  /** 上に残る切り替えの高さ（まとまりの見出しを、その下に残すため） */
  const barRef = useRef<HTMLDivElement>(null);
  const [barH, setBarH] = useState(0);
  const [today] = useState(todayJst);
  const [rawEvents, setRawEvents] = useState<DashboardEvent[]>([]);
  const [archiveMode, setArchiveMode] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey((n) => n + 1), []);

  // イベント管理（スマホ）から移ってきたとき（?kind=event）は、イベントだけに絞って開く
  useEffect(() => {
    const kind = new URLSearchParams(window.location.search).get("kind");
    if (kind === "kitchen") setKindFilter("store");
    else if (kind && (FILTER_KINDS as string[]).includes(kind)) setKindFilter(kind as FilterKind);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void Promise.all([
      getJson<DashboardResponse>("/api/organizer/dashboard", signal),
      getJson<{ stores?: StoreRecord[] }>("/api/organizer/stores", signal),
      getJson<RecruitmentDashboardResponse>("/api/organizer/recruitments-dashboard", signal),
      getJson<{ games?: OrganizerGame[] }>("/api/organizer/games", signal),
    ]).then(([events, stores, recruitments, games]) => {
      if (signal.aborted) return;
      setRawEvents(events?.events ?? []);
      const all = [
        ...fromEvents((events?.events ?? []).filter((e) => !isArchivedEvent(e))),
        ...fromStores(stores?.stores ?? null),
        ...fromRecruitments(recruitments),
        ...fromGames(games?.games ?? null),
      ];
      // 公開中→下書き→終了の順。同じ状態の中で、イベントは「開催中・これからの日付が近い順 → 日付の過ぎたもの（新しい順）」
      // （お店・募集など日付のないものは API の並びのまま）
      const today = todayJst();
      const lastDay = (i: Listing) => (i.event ? (i.event.endDate ?? i.event.date).slice(0, 10) : null);
      const isPast = (i: Listing) => {
        const d = lastDay(i);
        return d !== null && d < today;
      };
      all.sort((a, b) => {
        const s = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
        if (s !== 0) return s;
        const p = Number(isPast(a)) - Number(isPast(b));
        if (p !== 0) return p;
        if (!a.event || !b.event) return 0;
        return isPast(a) ? b.event.date.localeCompare(a.event.date) : a.event.date.localeCompare(b.event.date);
      });
      setItems(all);
    });
    return () => controller.abort();
  }, [reloadKey]);

  // 切り替えの部分の高さを追う（アーカイブの画面から戻ったときに作り直されるので、そのたびに見張り直す）
  useLayoutEffect(() => {
    const el = barRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setBarH(el.offsetHeight));
    ro.observe(el);
    setBarH(el.offsetHeight);
    return () => ro.disconnect();
  }, [archiveMode]);

  const archivedEvents = useMemo(() => rawEvents.filter(isArchivedEvent), [rawEvents]);

  /** タブで使う状態：日付の過ぎたイベントは、下書きでも「終了」に数える（下の「終わったもの」とそろえる） */
  const tabStatus = (i: Listing): Status => (groupOf(i, today) === "ended" ? "ended" : i.status);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (items ?? []).filter(
      (i) =>
        (tab === "all" || tabStatus(i) === tab) &&
        matchKind(i, kindFilter) &&
        (!q || i.title.toLowerCase().includes(q) || i.sub.toLowerCase().includes(q))
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tabStatus は today だけで決まる
  }, [items, tab, query, kindFilter, today]);

  const counts = useMemo(() => {
    // 種類の絞り込みと検索の文字に合う件数（タブの状態だけは問わない）
    const q = query.trim().toLowerCase();
    const c: Record<Tab, number> = { all: 0, public: 0, draft: 0, ended: 0 };
    for (const i of items ?? []) {
      if (!matchKind(i, kindFilter)) continue;
      if (q && !i.title.toLowerCase().includes(q) && !i.sub.toLowerCase().includes(q)) continue;
      c.all += 1;
      c[tabStatus(i)] += 1;
    }
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tabStatus は today だけで決まる
  }, [items, kindFilter, query, today]);

  const kindCounts = useMemo(() => {
    // 状態のタブと検索の文字に合う、種類ごとの件数
    const q = query.trim().toLowerCase();
    const c: Record<FilterKind, number> = { all: 0, event: 0, store: 0, volunteer: 0, game: 0 };
    for (const i of items ?? []) {
      if (tab !== "all" && tabStatus(i) !== tab) continue;
      if (q && !i.title.toLowerCase().includes(q) && !i.sub.toLowerCase().includes(q)) continue;
      c.all += 1;
      c[i.kind === "kitchen" ? "store" : i.kind] += 1;
    }
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tabStatus は today だけで決まる
  }, [items, tab, query, today]);

  /** まとまりごとに分ける（中の並びは、これから＝日付の近い順・終わったもの＝新しい順） */
  const groups = useMemo(() => {
    const g: Record<GroupId, Listing[]> = { upcoming: [], store: [], volunteer: [], game: [], ended: [] };
    for (const i of visible) g[groupOf(i, today)].push(i);
    const lastDay = (i: Listing) => (i.event ? (i.event.endDate ?? i.event.date).slice(0, 10) : (i.lastDay ?? ""));
    g.upcoming.sort((a, b) => (a.event?.date ?? "").localeCompare(b.event?.date ?? ""));
    // 募集・ゲームは、公開中 → 下書き、その中で期限の近い順（期限のないものは後ろ）
    const byStatusThenDay = (a: Listing, b: Listing) =>
      STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || (a.lastDay ?? "9999").localeCompare(b.lastDay ?? "9999");
    g.volunteer.sort(byStatusThenDay);
    g.game.sort(byStatusThenDay);
    g.ended.sort((a, b) => lastDay(b).localeCompare(lastDay(a)));
    return GROUP_ORDER.filter((id) => g[id].length > 0).map((id) => ({ id, items: g[id] }));
  }, [visible, today]);

  const searching = searchOpen || query.length > 0;
  /** 検索中・「終了」のタブ・終わったものしかないときは、たたまずに出す */
  const endedShown = endedOpen || searching || tab === "ended" || groups.every((gr) => gr.id === "ended");

  return (
    <div className="mx-auto w-full max-w-xl pb-6 tablet:max-w-[860px]">
      {/* 見出し1行：右に検索と種類の絞り込み。新しく掲載するのは下のナビの「＋」だけにする */}
      <header className="flex items-end justify-between gap-3 pt-1">
        <div className="min-w-0">
          <OrgEyebrow>LISTINGS</OrgEyebrow>
          <h1
            className="mt-0.5 flex items-baseline gap-2 text-[22px] font-bold tracking-[0.04em] text-[#163828]"
            style={{ fontFamily: SERIF }}
          >
            掲載管理
            {items ? (
              <span className="font-sans text-[13px] font-bold tracking-normal text-[#6b776f]">{items.length}件</span>
            ) : null}
          </h1>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {archivedEvents.length > 0 || archiveMode ? (
            <button
              type="button"
              onClick={() => setArchiveMode((v) => !v)}
              aria-pressed={archiveMode}
              aria-label={`アーカイブしたイベント ${archivedEvents.length}件`}
              className={cn(
                "relative flex h-10 w-10 items-center justify-center rounded-full border border-[#e3ece5] bg-white text-[#1f5e3a] shadow-[0_2px_6px_rgba(22,56,40,0.05)]",
                archiveMode && "border-[#173f2c] bg-[#173f2c] text-[#f3e6bf]"
              )}
            >
              <Archive className="h-[18px] w-[18px]" aria-hidden />
              <span className="absolute -right-0.5 -top-0.5 min-w-[16px] rounded-full bg-[#c9a54e] px-1 text-[9.5px] font-bold leading-[16px] text-[#0e2a1d]">
                {archivedEvents.length}
              </span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            aria-expanded={searching}
            aria-label="掲載を検索"
            className={cn(
              "flex h-10 w-10 items-center justify-center rounded-full border border-[#e3ece5] bg-white text-[#1f5e3a] shadow-[0_2px_6px_rgba(22,56,40,0.05)]",
              searching && "border-[#1f6a42] bg-[#eaf4ed]"
            )}
          >
            <Search className="h-[18px] w-[18px]" aria-hidden />
          </button>
        </div>
      </header>


      {archiveMode ? (
        <section aria-label="アーカイブしたイベント" className="mt-3">
          <button
            type="button"
            onClick={() => setArchiveMode(false)}
            className="mb-2 inline-flex min-h-[40px] items-center gap-1 text-[13px] font-bold text-[#173f2c]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            掲載一覧にもどる
          </button>
          <p className="mb-2 text-[12px] leading-relaxed text-[#6b776f]">
            アーカイブしたイベントです。押すと、下書きに戻す（復元）か、完全に削除できます。
          </p>
          {archivedEvents.length === 0 ? (
            <p className="rounded-[20px] border border-dashed border-[#d6e3da] bg-white px-4 py-6 text-center text-[13px] text-[#6b776f]">
              アーカイブしたイベントはありません
            </p>
          ) : (
            <ul className="divide-y divide-[#eef1ec] overflow-hidden rounded-[20px] border border-[#ebeee8] bg-white">
              {fromEvents(archivedEvents).map((item) => (
                <li key={item.id}>
                  <ListingRow item={item} today={today} />
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        <>
      {/* 状態の切り替え・検索・種類は、スクロールしても上に残す */}
      <div
        ref={barRef}
        className="sticky top-[calc(var(--mg-mobile-top-header-h,52px)+env(safe-area-inset-top,0px))] z-20 -mx-4 mt-3 space-y-2 bg-[#f9f9f6]/85 px-4 pb-2.5 pt-2 backdrop-blur-md min-[900px]:static min-[900px]:mx-0 min-[900px]:bg-transparent min-[900px]:px-0 min-[900px]:backdrop-blur-none"
      >
        {/* 種類（いちばん上の切り替え）。6つを3つずつ2段のタイルにして、名前と件数を横に並べる（1行だと窮屈だった） */}
        <div role="tablist" aria-label="種類" className="grid grid-cols-5 gap-1.5">
          {FILTER_KINDS.map((k) => {
            const on = kindFilter === k;
            const meta = k === "all" ? null : KIND_META[k];
            const Icon = meta ? meta.Icon : LayoutGrid;
            const n = kindCounts[k];
            return (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setKindFilter(k)}
                className={cn(
                  "flex min-h-[58px] min-w-0 flex-col items-center justify-center gap-1 overflow-hidden rounded-[14px] border px-1 py-1.5 text-center transition active:scale-[0.97] tablet:min-h-[46px] tablet:flex-row tablet:justify-start tablet:gap-1.5 tablet:pl-2 tablet:pr-1 tablet:text-left",
                  on
                    ? "border-[#d9bc6e]/70 bg-[radial-gradient(120%_90%_at_100%_0%,#2f6e4c_0%,#1d4a33_50%,#11301f_100%)] text-[#f6ebc8] shadow-[0_8px_18px_-8px_rgba(14,42,29,0.5)]"
                    : "border-[#ebe6d8] bg-white/85 text-[#1f2a24] shadow-[0_4px_12px_-8px_rgba(22,56,40,0.25)] hover:border-[#d9bc6e]"
                )}
              >
                <span
                  className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full"
                  style={on ? { background: "#f6ebc8", color: "#173f2c" } : meta ? { background: meta.bg, color: meta.color } : { background: "#eef3ef", color: "#173f2c" }}
                  aria-hidden
                >
                  <Icon className="h-[14px] w-[14px]" />
                </span>
                {/* 名前は切らずに出し、件数はその下に小さく（横に並べると長い名前と重なった） */}
                <span className="min-w-0 flex-1">
                  <span className="block whitespace-nowrap text-[11.5px] font-bold leading-tight tracking-[-0.06em] max-[369px]:text-[10.5px] min-[400px]:text-[12.5px] min-[400px]:tracking-[-0.03em]">
                    {meta ? TILE_LABEL[meta.label] ?? meta.label : "すべて"}
                  </span>
                  {items ? (
                    <span className={cn("block text-[10.5px] font-bold leading-tight tabular-nums", on ? "text-[#e6d29b]" : "text-[#9aa29c]")}>
                      {n}件
                    </span>
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>

        {/* 状態（選んだ種類の中での小さな切り替え） */}
        <div role="tablist" aria-label="掲載の状態" className="grid grid-cols-4 gap-0.5 rounded-full bg-white/80 p-1 shadow-[0_4px_12px_-8px_rgba(22,56,40,0.25)] ring-1 ring-inset ring-[#ebe6d8] tablet:inline-grid">
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.id)}
                className={cn(
                  "flex min-h-[32px] items-center justify-center gap-1 rounded-full px-3 text-[12px] font-bold transition",
                  active ? "bg-[#173f2c] text-[#f6ebc8] shadow-[0_2px_6px_rgba(14,42,29,0.25)]" : "text-[#6b776f] hover:text-[#173f2c]"
                )}
              >
                {t.label}
                {items ? <span className={cn("tabular-nums text-[11px]", active ? "text-[#e6d29b]" : "text-[#9aa49d]")}>{counts[t.id]}</span> : null}
              </button>
            );
          })}
        </div>

        {searching && (
          <label className="flex h-11 items-center gap-2 rounded-[14px] border border-[#e3ece5] bg-white px-3.5">
            <Search className="h-[18px] w-[18px] shrink-0 text-[#8a958d]" aria-hidden />
            <input
              type="search"
              value={query}
              autoFocus
              onChange={(e) => setQuery(e.target.value)}
              placeholder="タイトル・場所で検索"
              aria-label="掲載を検索"
              className="min-w-0 flex-1 bg-transparent text-[16px] text-[#163828] outline-none placeholder:text-[14px] placeholder:text-[#9aa49d]"
            />
          </label>
        )}
      </div>

      <section aria-label="掲載一覧" className="mt-1">
        {items === null ? (
          <div className="space-y-px overflow-hidden rounded-[20px] border border-[#ebeee8] bg-white">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-3 px-3 py-2.5">
                <div className="h-14 w-14 animate-pulse rounded-[14px] bg-[#e8ede4]" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-2/3 animate-pulse rounded bg-[#e8ede4]" />
                  <div className="h-3 w-1/2 animate-pulse rounded bg-[#eef2ec]" />
                </div>
              </div>
            ))}
          </div>
        ) : visible.length === 0 ? (
          items.length === 0 ? (
            <Link
              href="/organizer/new"
              className="relative flex flex-col items-center gap-2 overflow-hidden rounded-[24px] bg-[radial-gradient(120%_90%_at_100%_0%,#fff8e6_0%,#fbf0d6_50%,#f3e2b8_100%)] px-4 py-8 text-center shadow-[0_10px_28px_-8px_rgba(176,145,63,0.4)] ring-1 ring-inset ring-[#d9bc6e]/60"
            >
              <span className="pointer-events-none absolute -right-2 -top-6 select-none text-[120px] leading-none text-[#b0913f]/[0.12]" style={{ fontFamily: SERIF }} aria-hidden>
                載
              </span>
              <span className="relative flex h-12 w-12 items-center justify-center rounded-full bg-[#173f2c] text-[#f6ebc8] shadow-[0_4px_12px_rgba(14,42,29,0.3)]">
                <Plus className="h-5 w-5" strokeWidth={2.5} aria-hidden />
              </span>
              <span className="relative text-[18px] font-semibold tracking-[0.06em] text-[#173f2c]" style={{ fontFamily: SERIF }}>最初の掲載をはじめる</span>
              <span className="relative text-[12px] text-[#6b776f]">イベント・お店・教室・キッチンカー・募集・まち歩きを載せられます</span>
            </Link>
          ) : (
            <p className="rounded-[20px] border border-dashed border-[#d6e3da] bg-white px-4 py-6 text-center text-[13px] text-[#6b776f]">
              条件に合う掲載はありません
            </p>
          )
        ) : (
          <div className="space-y-5">
            {groups.map(({ id, items: list }) => {
              const meta = GROUP_META[id];
              const folded = id === "ended" && !endedShown;
              return (
                <section key={id} aria-labelledby={`group-${id}`}>
                  {/* まとまりの見出し：上に残る切り替えのすぐ下に残す */}
                  <div
                    className="sticky z-10 -mx-4 flex items-center gap-2.5 bg-[#f9f9f6]/90 px-5 pb-2 pt-2.5 backdrop-blur-md min-[900px]:static min-[900px]:mx-0 min-[900px]:bg-transparent min-[900px]:px-1 min-[900px]:backdrop-blur-none"
                    style={{ top: `calc(var(--mg-mobile-top-header-h,52px) + env(safe-area-inset-top,0px) + ${barH}px)` }}
                  >
                    {meta.kind ? (
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center self-center rounded-full bg-white shadow-[0_3px_8px_rgba(22,56,40,0.12)]"
                        style={{ color: KIND_META[meta.kind].color }}
                        aria-hidden
                      >
                        {(() => {
                          const KindIcon = KIND_META[meta.kind].Icon;
                          return <KindIcon className="h-4 w-4" />;
                        })()}
                      </span>
                    ) : null}
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5 text-[9px] font-semibold tracking-[0.26em] text-[#a8873a]">
                        <span className="h-px w-3 bg-[#b0913f]/70" aria-hidden />
                        {meta.en}
                      </span>
                      <span className="flex items-baseline gap-1.5">
                        <h2 id={`group-${id}`} className="text-[16px] font-semibold tracking-[0.06em] text-[#173f2c]" style={{ fontFamily: SERIF }}>
                          {meta.title}
                        </h2>
                        <span className="text-[12px] font-bold tabular-nums text-[#a3812f]">{list.length}</span>
                      </span>
                    </span>
                    <span className="mb-[9px] h-px flex-1 self-end bg-gradient-to-r from-[#e6d6a8] to-transparent" aria-hidden />
                    {meta.note ? (
                      <span className="mb-[3px] shrink-0 self-end text-[10.5px] font-semibold text-[#8a958d]">
                        {meta.always ? "∞ " : "⏱ "}
                        {meta.note}
                      </span>
                    ) : null}
                  </div>
                  {folded ? (
                    <button
                      type="button"
                      onClick={() => setEndedOpen(true)}
                      className="flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-[18px] border border-dashed border-[#d9dfd8] bg-white/60 text-[13px] font-bold text-[#5f6d64]"
                    >
                      終わった{list.length}件を見る
                      <ChevronDown className="h-4 w-4" aria-hidden />
                    </button>
                  ) : (
                    <ul
                      className={cn(
                        "divide-y divide-[#f1ece0] overflow-hidden rounded-[22px] bg-white/95 shadow-[0_10px_26px_-14px_rgba(22,56,40,0.3)] ring-1 ring-inset ring-[#ebe2c6]",
                        // タブレットは2列。1件だけのときは横幅いっぱい（右半分が空かないように）
                        list.length > 1 &&
                          "tablet:grid tablet:grid-cols-2 tablet:divide-y-0 tablet:[&>li]:border-b tablet:[&>li]:border-[#f1ece0] tablet:[&>li:nth-child(odd)]:border-r"
                      )}
                    >
                      {list.map((item) => (
                        <li key={item.id}>
                          <ListingRow
                            item={item}
                            today={today}
                           
                            onMore={setMenuItem}
                            showKind={!meta.kind}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </section>

        </>
      )}

      <ListingMenu item={menuItem} onClose={closeMenu} onDeleted={reload} />
    </div>
  );
}

/** 新しく掲載するの「作りかけの続き」：下書きだけ（イベント・お店・募集・ゲーム）。掲載管理と同じ読み方 */
export type DraftListing = Pick<Listing, "id" | "kind" | "title" | "imageUrl" | "href">;
export async function loadDraftListings(signal: AbortSignal): Promise<DraftListing[]> {
  const [events, stores, recruitments, games] = await Promise.all([
    getJson<DashboardResponse>("/api/organizer/dashboard", signal),
    getJson<{ stores?: StoreRecord[] }>("/api/organizer/stores", signal),
    getJson<RecruitmentDashboardResponse>("/api/organizer/recruitments-dashboard", signal),
    getJson<{ games?: OrganizerGame[] }>("/api/organizer/games", signal),
  ]);
  return [
    ...fromEvents((events?.events ?? []).filter((e) => !isArchivedEvent(e))),
    ...fromStores(stores?.stores ?? null),
    ...fromRecruitments(recruitments),
    ...fromGames(games?.games ?? null),
  ]
    .filter((x) => x.status === "draft")
    .map(({ id, kind, title, imageUrl, href }) => ({ id, kind, title, imageUrl, href }));
}
