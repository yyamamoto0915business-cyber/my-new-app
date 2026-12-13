"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { ChevronRight, CircleHelp, Megaphone, MessagesSquare, Search } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { isGuestSplashReturnPath } from "@/lib/top-mode-active";

const FADE_MS = 600;
/** 選ぶのは3つだけ。行のどこを押しても進む */
const ROWS = [
  { href: "/", Icon: Search, bg: "#e8f0f3", color: "#3d6b85", title: "まちの情報をさがす", desc: "イベント・お店・募集" },
  { href: "/posts", Icon: MessagesSquare, bg: "#f8efe0", color: "#a8762f", title: "みんなの投稿を見る", desc: "まちの写真とおすすめの場所" },
  { href: "/auth?next=/organizer/listings", Icon: Megaphone, bg: "#e7f1ea", color: "#3f7a53", title: "掲載する", desc: "イベントやお店を無料で載せる" },
] as const;
const NAV_DELAY_MS = 120;
const SPLASH_DISMISSED_KEY = "mg-splash-dismissed";

function isOrganizerPath(pathname: string, search = ""): boolean {
  if (pathname.startsWith("/organizer")) return true;
  if (pathname === "/auth" || pathname.startsWith("/auth/")) {
    const next = new URLSearchParams(search).get("next");
    if (next?.startsWith("/organizer")) return true;
  }
  return false;
}

function isSplashDismissed(persistent: boolean): boolean {
  try {
    const storage = persistent ? localStorage : sessionStorage;
    return storage.getItem(SPLASH_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

function markSplashDismissed(persistent: boolean): void {
  try {
    const storage = persistent ? localStorage : sessionStorage;
    storage.setItem(SPLASH_DISMISSED_KEY, "1");
  } catch {
    // storage 不可時はスキップ
  }
}

function clearSessionSplashDismissed(): void {
  try {
    sessionStorage.removeItem(SPLASH_DISMISSED_KEY);
  } catch {
    // ignore
  }
}

function resolveSplashVisibility(
  pathname: string,
  search: string,
  user: User | null
): { ready: boolean; gone: boolean } {
  // 申込確認シートの見た目確認中はスプラッシュを出さない
  if (new URLSearchParams(search).get("previewApplyConfirm") === "1") {
    return { ready: false, gone: true };
  }

  if (isOrganizerPath(pathname, search)) {
    return { ready: false, gone: true };
  }

  if (user) {
    if (pathname !== "/") return { ready: false, gone: true };
    if (isSplashDismissed(true)) return { ready: false, gone: true };
    return { ready: true, gone: false };
  }

  if (isGuestSplashReturnPath(pathname)) {
    clearSessionSplashDismissed();
    return { ready: true, gone: false };
  }

  return { ready: false, gone: true };
}

/** 画面の下に置く、淡い色のまち並み（家・木・塔・提灯） */
function SplashTownscape() {
  return (
    <div
      className="sp-town"
      aria-hidden
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 1,
        height: "min(26vh, 220px)",
        pointerEvents: "none",
      }}
    >
      <svg
        viewBox="0 0 400 140"
        preserveAspectRatio="xMidYMax slice"
        width="100%"
        height="100%"
      >
        <defs>
          <linearGradient id="spTownFade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0.7" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="1" stopColor="#ffffff" stopOpacity="0.55" />
          </linearGradient>
        </defs>

        {/* 遠くの山 */}
        <path
          d="M0 92 Q60 58 120 80 T240 70 T400 78 V140 H0 Z"
          fill="#f4eee2"
          opacity="0.9"
        />

        {/* まち並み */}
        <g fill="#ebe2d0">
          <rect x="22" y="88" width="26" height="40" />
          <path d="M18 90 L35 74 L52 90 Z" />
          <circle cx="66" cy="98" r="12" />
          <rect x="64" y="104" width="3" height="20" />
          <rect x="84" y="80" width="18" height="48" />
          <path d="M81 82 L93 66 L105 82 Z" />
          <rect x="112" y="94" width="34" height="34" />
          <path d="M108 96 L129 80 L150 96 Z" />
          {/* 塔 */}
          <rect x="176" y="62" width="14" height="66" />
          <path d="M172 64 L183 46 L194 64 Z" />
          <rect x="181" y="38" width="4" height="10" />
          <rect x="198" y="90" width="30" height="38" />
          <path d="M194 92 L213 76 L232 92 Z" />
          <circle cx="248" cy="96" r="14" />
          <rect x="246" y="104" width="3" height="22" />
          <rect x="268" y="84" width="22" height="44" />
          <path d="M264 86 L279 70 L294 86 Z" />
          <rect x="302" y="96" width="36" height="32" />
          <path d="M298 98 L320 82 L342 98 Z" />
          <circle cx="358" cy="100" r="11" />
          <rect x="356" y="106" width="3" height="20" />
          <rect x="372" y="88" width="24" height="40" />
          <path d="M368 90 L384 76 L400 90 Z" />
        </g>

        {/* 窓のあかり */}
        <g fill="#f1cc72">
          <rect x="30" y="98" width="5" height="6" rx="1" />
          <rect x="90" y="92" width="5" height="6" rx="1" />
          <rect x="121" y="104" width="5" height="6" rx="1" />
          <rect x="133" y="104" width="5" height="6" rx="1" />
          <rect x="181" y="76" width="4" height="6" rx="1" />
          <rect x="206" y="100" width="5" height="6" rx="1" />
          <rect x="275" y="96" width="5" height="6" rx="1" />
          <rect x="314" y="106" width="5" height="6" rx="1" />
          <rect x="380" y="98" width="5" height="6" rx="1" />
        </g>

        {/* 提灯のひも */}
        <path
          d="M48 70 Q120 86 176 72 M190 72 Q260 88 330 74"
          fill="none"
          stroke="#b89d6a"
          strokeWidth="0.8"
          opacity="0.7"
        />
        <g fill="#ec9f86">
          <ellipse cx="78" cy="78" rx="3" ry="4" />
          <ellipse cx="112" cy="81" rx="3" ry="4" />
          <ellipse cx="146" cy="79" rx="3" ry="4" />
          <ellipse cx="226" cy="80" rx="3" ry="4" />
          <ellipse cx="262" cy="82" rx="3" ry="4" />
          <ellipse cx="298" cy="79" rx="3" ry="4" />
        </g>

        {/* 手前の丘 */}
        <path
          d="M0 122 Q100 108 200 118 T400 116 V140 H0 Z"
          fill="#f8f3ea"
        />
        <rect x="0" y="0" width="400" height="140" fill="url(#spTownFade)" />
      </svg>
    </div>
  );
}

export function SplashScreen() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  /** SSR/CSR で一致させるため初期は非表示。表示可否は useEffect でのみ決める */
  const [ready, setReady] = useState(false);
  const [fading, setFading] = useState(false);
  const [gone, setGone] = useState(true);
  const applyVisibility = useCallback((authUser: User | null) => {
    const { pathname, search } = window.location;
    const next = resolveSplashVisibility(pathname, search, authUser);
    setReady(next.ready);
    setGone(next.gone);
  }, []);

  // スプラッシュ専用: getSession のみ（リトライ/API 補完なしで即判定）
  useEffect(() => {
    const supabase = createClient();
    if (!supabase) {
      applyVisibility(null);
      return;
    }

    let cancelled = false;

    void supabase.auth.getSession().then(({ data: { session } }) => {
      if (cancelled) return;
      const authUser = session?.user ?? null;
      setUser(authUser);
      applyVisibility(authUser);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (cancelled) return;
      const authUser = session?.user ?? null;
      setUser(authUser);
      applyVisibility(authUser);
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [applyVisibility]);

  const dismiss = useCallback(() => {
    if (fading) return;
    if (user) markSplashDismissed(true);
    setFading(true);
    setTimeout(() => setGone(true), FADE_MS);
  }, [fading, user]);

  const navigate = useCallback(
    (href: string) => {
      const target = new URL(href, window.location.origin);
      if (user) {
        markSplashDismissed(true);
      } else if (isOrganizerPath(target.pathname, target.search)) {
        markSplashDismissed(false);
      }
      const sameLocation =
        target.pathname === window.location.pathname &&
        target.search === window.location.search;

      if (sameLocation) {
        dismiss();
        return;
      }

      const path = `${target.pathname}${target.search}${target.hash}`;
      // ログイン画面はソフト遷移だと Suspense の「読み込み中」で止まる。
      // クリックと同じターンでフル遷移する。
      if (target.pathname === "/auth" || target.pathname.startsWith("/auth/")) {
        window.location.assign(path);
        return;
      }

      dismiss();
      setTimeout(() => router.push(path), NAV_DELAY_MS);
    },
    [dismiss, router, user]
  );

  if (!ready || gone) return null;

  return (
    <>
      <style>{`
        @keyframes spIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
        .sp-root { position: fixed; inset: 0; z-index: 9999; overflow: hidden; color: #1d3a2b;
          background: radial-gradient(120% 70% at 85% 0%, rgba(232,200,120,.22) 0%, rgba(232,200,120,0) 60%), linear-gradient(170deg, #fffdf8 0%, #fbf6ea 100%); }
        .sp-scroll { position: relative; z-index: 2; height: 100%; overflow-y: auto; display: flex; flex-direction: column;
          padding: max(14px, env(safe-area-inset-top)) max(22px, env(safe-area-inset-right)) max(24px, env(safe-area-inset-bottom)) max(22px, env(safe-area-inset-left)); }
        .sp-top { display: flex; justify-content: flex-end; align-items: center; gap: 14px; flex: none; }
        .sp-guide { display: inline-flex; align-items: center; gap: 4px; min-height: 40px; font-size: 13px; color: #8a6a2e; }
        .sp-login { min-height: 40px; padding: 0 18px; border-radius: 999px; border: 1px solid rgba(201,165,78,.55); background: #fff; font-size: 13px; }
        .sp-main { width: 100%; max-width: 420px; margin: auto; padding: 16px 0; display: flex; flex-direction: column; align-items: center; animation: spIn .6s ease-out both; }
        .sp-face { width: 124px; height: 124px; border-radius: 50%; box-shadow: 0 8px 24px rgba(90,70,30,.12); }
        .sp-name { margin-top: 14px; padding-left: .28em; font-size: 24px; font-weight: 600; letter-spacing: .28em; font-family: var(--font-noto-serif-jp, serif); }
        .sp-title { margin: 26px 0 24px; font-size: 21px; font-weight: 600; letter-spacing: .08em; text-align: center; font-family: var(--font-noto-serif-jp, serif); }
        .sp-rows { width: 100%; display: flex; flex-direction: column; gap: 12px; }
        .sp-row { display: flex; align-items: center; gap: 14px; width: 100%; padding: 15px 16px; text-align: left; background: #fff; border: 1px solid #eadfc6; border-radius: 18px; box-shadow: 0 4px 14px rgba(90,70,30,.06); transition: transform .15s ease; }
        .sp-row:active { transform: scale(.98); }
        .sp-ic { width: 46px; height: 46px; flex: none; display: flex; align-items: center; justify-content: center; border-radius: 999px; }
        .sp-tx { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
        .sp-tx b { font-size: 17px; font-weight: 600; letter-spacing: .04em; font-family: var(--font-noto-serif-jp, serif); }
        .sp-tx small { font-size: 12px; color: #77736a; }
        .sp-later { margin-top: 14px; min-height: 44px; padding: 0 20px; font-size: 13px; color: #77736a; text-decoration: underline; text-underline-offset: 4px; }
        .sp-root button { cursor: pointer; }
        .sp-town { opacity: .6; }
        @media (max-height: 720px) {
          .sp-face { width: 92px; height: 92px; }
          .sp-name { margin-top: 8px; font-size: 20px; }
          .sp-title { margin: 14px 0; font-size: 19px; }
          .sp-rows { gap: 8px; }
          .sp-row { padding: 10px 14px; }
          .sp-ic { width: 40px; height: 40px; }
        }
        .sp-hero, .sp-act { width: 100%; display: flex; flex-direction: column; align-items: center; }
        .sp-halo { display: inline-flex; border-radius: 50%; }
        .sp-lead, .sp-ask, .sp-br { display: none; }
        @media (min-width: 900px) and (min-height: 560px) {
          .sp-main { max-width: 1000px; flex-direction: row; align-items: center; gap: 80px; padding: 24px 40px; }
          .sp-hero { flex: 1; align-items: flex-start; text-align: left; }
          .sp-halo { padding: 14px; background: radial-gradient(circle, rgba(232,200,120,.28) 0%, rgba(232,200,120,0) 70%); }
          .sp-face { width: 188px; height: 188px; }
          .sp-name { margin-top: 18px; font-size: 26px; padding-left: 0; }
          .sp-title { margin: 22px 0 14px; font-size: 38px; text-align: left; line-height: 1.4; }
          .sp-br { display: inline; }
          .sp-scroll { padding-bottom: calc(min(26vh, 220px) * .55); }
          .sp-lead { display: block; font-size: 15px; color: #5f5a4f; letter-spacing: .04em; }
          .sp-act { flex: none; width: 420px; padding: 28px; background: rgba(255,255,255,.55); border: 1px solid #efe5cf; border-radius: 26px; box-shadow: 0 18px 50px rgba(90,70,30,.08); backdrop-filter: blur(6px); }
          .sp-ask { display: block; align-self: flex-start; margin: 0 0 14px 4px; font-size: 13px; color: #8a6a2e; letter-spacing: .08em; }
          .sp-row { padding: 18px 18px; }
          .sp-row:hover { transform: translateY(-2px); box-shadow: 0 10px 24px rgba(90,70,30,.10); }
          .sp-later { margin-top: 10px; }
          .sp-town { opacity: .7; }
        }
        @media (min-width: 900px) and (min-height: 560px) and (max-height: 760px) {
          .sp-face { width: 128px; height: 128px; }
          .sp-name { margin-top: 10px; font-size: 22px; }
          .sp-title { margin: 12px 0 10px; font-size: 30px; }
          .sp-act { padding: 20px 22px; }
          .sp-rows { gap: 10px; }
          .sp-row { padding: 12px 16px; }
          .sp-later { margin-top: 4px; }
        }
        @media (prefers-reduced-motion: reduce) { .sp-main, .sp-town { animation: none; } }
      `}</style>

      <div
        className="sp-root"
        style={{ opacity: fading ? 0 : 1, transition: `opacity ${FADE_MS}ms ease`, pointerEvents: fading ? "none" : "auto" }}
      >
        <SplashTownscape />
        <div className="sp-scroll">
          <div className="sp-top">
            <button type="button" className="sp-guide" onClick={() => navigate("/guide")} aria-label="使い方ガイド（読みもの・街ガイド）">
              <CircleHelp size={15} strokeWidth={1.35} aria-hidden />
              使い方ガイド
            </button>
            <button type="button" className="sp-login" onClick={() => navigate("/auth?next=/")}>
              ログイン
            </button>
          </div>

          <div className="sp-main">
            <div className="sp-hero">
              <span className="sp-halo">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/brand/teku-icon.png" alt="" className="sp-face" />
              </span>
              <p className="sp-name">まちのは</p>
              <h1 className="sp-title">まちの出来事に、<br className="sp-br" />出会う。</h1>
              <p className="sp-lead">イベント・お店・まちの投稿を、ひとつの場所で。</p>
            </div>
            <div className="sp-act">
            <p className="sp-ask">なにをしますか？</p>
            <div className="sp-rows">
              {ROWS.map(({ href, Icon, bg, color, title, desc }) => (
                <button key={href} type="button" className="sp-row" onClick={() => navigate(href)}>
                  <span className="sp-ic" style={{ background: bg, color }} aria-hidden>
                    <Icon size={22} strokeWidth={1.8} />
                  </span>
                  <span className="sp-tx">
                    <b>{title}</b>
                    <small>{desc}</small>
                  </span>
                  <ChevronRight size={20} strokeWidth={2} color="#b48f45" aria-hidden />
                </button>
              ))}
            </div>
            <button type="button" className="sp-later" onClick={dismiss}>
              あとで決める
            </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
