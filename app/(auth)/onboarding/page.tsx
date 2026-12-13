"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { ArrowRight, ChevronRight, Gamepad2, Images, Loader2, Megaphone, Search } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useSupabaseUser } from "@/hooks/use-supabase-user";
import { setModeCookie, type ModePreference } from "@/lib/mode-preference";
import { safeInAppPath } from "@/lib/native/app-shell";
import { PREFECTURES } from "@/lib/prefectures";
import { getRegionPreference, setRegionPreference } from "@/lib/area-preference-storage";
import { SIGNUP_NEXT_KEY } from "@/lib/signup-next";

const AUTH_DISABLED = process.env.NEXT_PUBLIC_AUTH_DISABLED === "true";

type Role = "ATTENDEE" | "VOLUNTEER" | "ORGANIZER";

/** 何からはじめるか。押したらすぐ、その場所へ移る */
const CHOICES: {
  id: string;
  role: Role;
  Icon: LucideIcon;
  title: string;
  desc: string;
  href: string;
  /** アイコンの丸の色（globals.css の mg-wel__choice-icon--*） */
  tone: "sky" | "warm" | "rose" | "leaf";
}[] = [
  {
    id: "find",
    role: "ATTENDEE",
    Icon: Search,
    title: "イベント・お店をさがす",
    desc: "申し込み・参加パス・お店のクーポン",
    href: "/",
    tone: "sky",
  },
  {
    id: "play",
    role: "ATTENDEE",
    Icon: Gamepad2,
    title: "ゲームで遊ぶ",
    desc: "近くのスタンプラリーやクイズ。参加コードからも",
    href: "/?kind=game",
    tone: "warm",
  },
  {
    id: "post",
    role: "VOLUNTEER",
    Icon: Images,
    title: "写真を投稿する",
    desc: "まちの「いいな」を残して、マイアルバムに",
    href: "/posts",
    tone: "rose",
  },
  {
    id: "host",
    role: "ORGANIZER",
    Icon: Megaphone,
    title: "主催・掲載する",
    desc: "イベント・お店・募集を掲載して、受付まで",
    // 主催者の名前はニックネームと別に、「主催者としてはじめる」で決めてもらう
    href: "/organizer/register",
    tone: "leaf",
  },
];

/** 戻り先に合わせたボタンの言葉（分からないときは「さっきの画面に戻る」） */
function returnLabel(next: string): string {
  const [path, query = ""] = next.split("?");
  const seg = path.split("/")[1] ?? "";
  if (/apply|application|entry/.test(path) || /(^|&)(apply|entry)=/.test(query)) return "申し込みに戻る";
  if (path === "/organizer/register") return "主催者の登録に進む";
  if (seg === "events") return "イベントのページに戻る";
  if (seg === "recruitments") return "募集のページに戻る";
  if (seg === "stores") return "お店のページに戻る";
  if (seg === "kitchen-cars") return "キッチンカーのページに戻る";
  if (seg === "play" || seg === "games") return "ゲームに戻る";
  if (seg === "pass") return "参加パスに戻る";
  if (seg === "checkout" || seg === "pay" || seg === "payment") return "お支払いに戻る";
  if (seg === "posts") return "投稿に戻る";
  return "さっきの画面に戻る";
}

function roleToMode(role: Role): ModePreference {
  if (role === "VOLUNTEER") return "VOLUNTEER";
  if (role === "ORGANIZER") return "ORGANIZER";
  return "EVENT";
}

/** 戻り先：proxy が渡す ?next、なければメールで登録したときに覚えておいた画面 */
function readNext(): string {
  if (typeof window === "undefined") return "/";
  const fromQuery = new URLSearchParams(window.location.search).get("next");
  let fromSignup: string | null = null;
  try {
    fromSignup = window.localStorage.getItem(SIGNUP_NEXT_KEY);
  } catch {
    fromSignup = null;
  }
  return safeInAppPath(fromQuery || fromSignup);
}

export default function OnboardingPage() {
  const { user, loading: authLoading } = useSupabaseUser();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  /** 押したカード（読み込み中の印を出す）。"skip" は「まずは見てみる」、"next" は戻り先へ */
  const [submitting, setSubmitting] = useState<string | null>(null);
  const [nickname, setNickname] = useState("");
  const [prefecture, setPrefecture] = useState("");
  // 送信成功時は自前で遷移するため、role 反映後の自動リダイレクトを抑止する
  const redirectingRef = useRef(false);
  /** 終わったあとの戻り先（proxy が渡す）。チームの招待から来たときは招待の画面 */
  const [deviceNext] = useState(readNext);
  // 端末に残っていないとき（確認メールを別のブラウザで開いたなど）は、アカウントに持たせた戻り先を使う
  const next = deviceNext !== "/" ? deviceNext : safeInAppPath(user?.user_metadata?.signup_next as string | undefined);
  /** 申し込みやクーポンなどの途中で登録した人。選ばせずに、元の画面へ戻す */
  const hasReturn = next !== "/";
  const fromTeamInvite = next.startsWith("/team/join/");
  // 運営が代わりに作った主催者ページの受け取りから来た人も、自分の団体は作らない（作ると受け取れなくなる）
  const fromClaim = next.startsWith("/claim/");

  const currentRole = user?.user_metadata?.role as string | undefined;

  // 名前の初期値（Google・Apple の名前など）と、前に選んだ地域
  useEffect(() => {
    if (!user) return;
    const meta = user.user_metadata ?? {};
    const initial = ((meta.display_name as string | undefined) ?? (meta.full_name as string | undefined) ?? (meta.name as string | undefined) ?? "").trim();
    setNickname((v) => v || initial.slice(0, 30));
    setPrefecture((v) => v || getRegionPreference().prefecture || "");
  }, [user]);

  // レンダー中に router を呼ぶと "Cannot update a component while rendering" になるため副作用で遷移する
  useEffect(() => {
    if (authLoading || redirectingRef.current) return;
    if (!user) {
      router.replace(AUTH_DISABLED ? "/" : "/auth");
      return;
    }
    if (currentRole) {
      router.replace(next);
    }
  }, [authLoading, user, currentRole, router, next]);

  const saveRole = async (role: Role, destination: string, kind: string) => {
    setError(null);
    const supabase = createClient();
    if (!supabase || !user) {
      setError("ログインが必要です");
      return;
    }

    setSubmitting(kind);
    try {
      // 主催は先にレコードを作る（role 保存後に失敗すると onboarding に戻れなくなるため）
      if (role === "ORGANIZER" && destination !== "/organizer/register") {
        const organizationName =
          nickname.trim() ||
          (user.user_metadata?.display_name as string | undefined)?.trim() ||
          (user.user_metadata?.name as string | undefined)?.trim() ||
          user.email?.split("@")[0] ||
          "主催者";
        const res = await fetch("/api/organizer/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ organizationName }),
        });
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          throw new Error(json.error ?? "主催者登録に失敗しました");
        }
      }

      // ニックネームと地域（入っていれば）。失敗しても始められるようにする
      const name = nickname.trim();
      if (name || prefecture) {
        await supabase
          .from("profiles")
          .upsert(
            {
              id: user.id,
              email: user.email ?? null,
              ...(name ? { display_name: name } : {}),
              ...(prefecture ? { region: prefecture } : {}),
              updated_at: new Date().toISOString(),
            },
            { onConflict: "id" },
          )
          .then(() => undefined, () => undefined);
      }
      if (prefecture) setRegionPreference({ prefecture, city: "", setAsHome: true });
      try {
        window.localStorage.removeItem(SIGNUP_NEXT_KEY);
      } catch {
        /* ignore */
      }

      const { error: updateError } = await supabase.auth.updateUser({ data: { role, signup_next: null, ...(name ? { display_name: name } : {}) } });
      if (updateError) throw updateError;
      // proxy の role 判定で再び /onboarding に戻されないようセッションを更新
      await supabase.auth.refreshSession();

      setModeCookie(roleToMode(role));
      redirectingRef.current = true;
      // ページごと開き直す（router.push のすぐあとに router.refresh を呼ぶと、移動が打ち消されて読み込み中のまま止まることがあった）
      window.location.assign(destination);
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存に失敗しました");
      setSubmitting(null);
    }
  };

  // role 未設定のままだと proxy にここへ戻されるため、「まずは見てみる」も参加者として保存してから移動する
  const handleSkip = () => {
    void saveRole("ATTENDEE", next, hasReturn ? "next" : "skip");
  };

  // 読み込み中・未ログイン・role 設定済み（＝上の useEffect でリダイレクト対象）はフォームを描画しない
  if (authLoading || !user || currentRole) {
    return (
      <div className="flex min-h-screen-dvh items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-zinc-400" aria-label="読み込み中" />
      </div>
    );
  }

  const busy = submitting !== null;

  // チームの招待から来た人：自分の団体はいらないので、選ばせずに利用者として始めて招待の画面へ戻す
  if (fromTeamInvite || fromClaim) {
    return (
      <div className="flex min-h-screen-dvh items-center justify-center bg-[var(--mg-paper)] px-5 dark:bg-zinc-950">
        <div className="w-full max-w-md rounded-3xl border border-zinc-200/70 bg-white p-6 text-center shadow-xl shadow-zinc-900/5 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-[11px] font-semibold tracking-[0.25em] text-[var(--accent)] uppercase">まちのは</p>
          <h1 className="mt-3 text-[20px] font-bold leading-snug text-zinc-900 dark:text-zinc-50">{fromClaim ? "主催者ページを受け取ります" : "チームの招待に参加します"}</h1>
          <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            {fromClaim
              ? "団体の情報の登録はいりません。運営が用意した主催者ページを、このアカウントで受け取ります。"
              : "団体の情報の登録はいりません。参加すると、招待してくれた団体の主催者の画面を、一緒に使えるようになります。"}
          </p>
          {error ? (
            <p className="mt-3 text-sm font-bold text-red-600" role="alert">
              {error}
            </p>
          ) : null}
          <button
            type="button"
            onClick={() => void saveRole("ATTENDEE", next, "skip")}
            disabled={busy}
            className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] text-[15px] font-bold text-white disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
            {fromClaim ? "受け取りの画面へ進む" : "招待の画面へ進む"}
            {busy ? null : <ArrowRight className="h-4 w-4" aria-hidden />}
          </button>
        </div>
      </div>
    );
  }

  const profileFields = (
    <div className="mg-wel__card">
      <label className="mg-wel__field block">
        <span className="mg-wel__label">ニックネーム</span>
        <input
          type="text"
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          maxLength={30}
          placeholder="例：まちのはなこ"
          autoComplete="nickname"
          enterKeyHint="done"
          className="mg-wel__input"
        />
      </label>
      <label className="mg-wel__field block">
        <span className="mg-wel__label">
          よく行く地域<span className="mg-wel__hint">ホームのおすすめに使います</span>
        </span>
        <span className="mg-wel__select-wrap block">
          <select
            value={prefecture}
            onChange={(e) => setPrefecture(e.target.value)}
            className={`mg-wel__input${prefecture ? "" : " is-empty"}`}
          >
            <option value="">あとで選ぶ</option>
            {PREFECTURES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </span>
      </label>
    </div>
  );

  /** マスコットとふきだし・小見出し・明朝の見出し・説明・金の区切り（はじめの画面と同じ形） */
  const welcomeHead = (bubble: React.ReactNode, title: string, sub: string) => (
    <>
      <div className="mg-wel__mascot-row" aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/organizer/games/hub-mascot-stamp.png" alt="" className="mg-wel__mascot" />
        <span className="mg-wel__bubble">{bubble}</span>
      </div>
      <p className="mg-wel__eyebrow">WELCOME</p>
      <h1 className="mg-wel__title">{title}</h1>
      <p className="mg-wel__sub">{sub}</p>
      <div className="mg-wel__divider" aria-hidden>
        <span />
        <span />
        <span />
      </div>
    </>
  );

  // 申し込みやクーポンの途中で登録した人：名前と地域だけ聞いて、元の画面へ戻す
  if (hasReturn) {
    return (
      <div className="mg-wel">
        <div className="mg-wel__inner">
          {welcomeHead(
            <>
              登録できたよ！
              <br />
              さっきの続きへ
            </>,
            "登録ができました",
            "ニックネームを決めて、さっきの画面に戻りましょう。どちらも、あとからマイページで変えられます。",
          )}
          {profileFields}
          {error ? (
            <p role="alert" className="mg-wel__error">
              {error}
            </p>
          ) : null}
          <button type="button" onClick={handleSkip} disabled={busy} className="mg-wel__primary">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
            {returnLabel(next)}
            {busy ? null : <ArrowRight className="h-4 w-4" aria-hidden />}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mg-wel">
      <div className="mg-wel__inner">
        {/* 急いでいる人のために、上にも「あとで」を置く */}
        <div className="mg-wel__skip-row">
          <button type="button" onClick={handleSkip} disabled={busy} className="mg-wel__skip">
            あとで
            <ChevronRight className="h-4 w-4" aria-hidden />
          </button>
        </div>
        {welcomeHead(
          <>
            ようこそ！
            <br />
            まちを歩いてみよう
          </>,
          "ようこそ、まちのはへ",
          "名前と地域を教えてください。どちらも、あとからマイページで変えられます。",
        )}

        {profileFields}

        <h2 className="mg-wel__section">何からはじめますか？</h2>
        <p className="mg-wel__section-sub">押すと、すぐにその画面へ移ります。ほかの機能も、いつでも使えます。</p>
        <ul className="mg-wel__choices">
          {CHOICES.map(({ id, role, Icon, title, desc, href, tone }) => (
            <li key={id}>
              <button
                type="button"
                disabled={busy}
                onClick={() => void saveRole(role, href, id)}
                className="mg-wel__choice"
              >
                <span className={`mg-wel__choice-icon mg-wel__choice-icon--${tone}`}>
                  <Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="mg-wel__choice-title">{title}</span>
                  <span className="mg-wel__choice-desc">{desc}</span>
                </span>
                {submitting === id ? (
                  <Loader2 className="h-5 w-5 shrink-0 animate-spin text-[#a8873f]" aria-label="準備中" />
                ) : (
                  <ChevronRight className="mg-wel__choice-arrow h-5 w-5 shrink-0" aria-hidden />
                )}
              </button>
            </li>
          ))}
        </ul>

        {error ? (
          <p role="alert" className="mg-wel__error">
            {error}
          </p>
        ) : null}

        <button type="button" onClick={handleSkip} disabled={busy} className="mg-wel__later">
          {submitting === "skip" ? "移動しています..." : "あとで決めて、まずは見てみる"}
        </button>
      </div>
    </div>
  );
}
