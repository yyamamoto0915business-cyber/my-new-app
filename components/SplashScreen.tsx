"use client";

import { Fragment, useEffect, useRef, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import {
  ArrowRight,
  CircleHelp,
  Heart,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { WELCOME_ROLE_CARDS } from "@/components/welcome/welcome-splash-shared";
import { isGuestSplashReturnPath } from "@/lib/top-mode-active";

const FADE_MS = 600;
/** スマホのカードのボタン（3つとも「見る」にならないよう、カードごとに） */
const CARD_SHORT_CTA: Record<string, string> = {
  "/": "さがす",
  "/posts": "のぞく",
  "/auth?next=/organizer/listings": "はじめる",
};
/** カードの上に小さく入れる英字（金色・細く） */
const CARD_KICKERS: Record<string, string> = {
  "/": "EVENTS & SHOPS",
  "/posts": "COMMUNITY",
  "/auth?next=/organizer/listings": "FOR ORGANIZERS",
};
const NAV_DELAY_MS = 120;
const PETAL_COUNT = 22;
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

const SAKURA_COLORS = [
  "#F2B8C6", "#EFA7B8", "#F7CBD5", "#E9A0B4",
  "#E4C98A", "#D9B66A",
];

type Petal = {
  x: number; y: number;
  vx: number; vy: number;
  rot: number; vrot: number;
  r: number; color: string;
  sway: number; ss: number; alpha: number;
};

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

function drawBackground(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const W = canvas.width = window.innerWidth;
  const H = canvas.height = window.innerHeight;

  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0,    "#FFFEFB");
  grad.addColorStop(0.3,  "#FFFAF2");
  grad.addColorStop(0.55, "#FFFDF9");
  grad.addColorStop(0.8,  "#FDF7EC");
  grad.addColorStop(1,    "#FFFBF4");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  const gold = ctx.createLinearGradient(0, H * 0.3, W, H * 0.7);
  gold.addColorStop(0,   "rgba(200,170,80,0)");
  gold.addColorStop(0.5, "rgba(215,185,90,0.10)");
  gold.addColorStop(1,   "rgba(200,170,80,0)");
  ctx.fillStyle = gold;
  ctx.fillRect(0, 0, W, H);

  const bands: [number, number, number, number, string][] = [
    [0, 0, W * 0.5, H, "rgba(255,255,255,0.65)"],
    [W * 0.3, 0, W, H * 0.6, "rgba(255,255,255,0.45)"],
    [W, 0, W * 0.4, H, "rgba(255,244,222,0.35)"],
  ];
  for (const [x0, y0, x1, y1, c] of bands) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, c); g.addColorStop(0.4, c); g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g; ctx.globalAlpha = 0.5; ctx.fillRect(0, 0, W, H);
  }
  ctx.globalAlpha = 1;

  const spot = ctx.createRadialGradient(W * 0.5, H * 0.4, 0, W * 0.5, H * 0.4, W * 0.5);
  spot.addColorStop(0, "rgba(255,255,255,0.85)");
  spot.addColorStop(1, "rgba(255,250,240,0)");
  ctx.fillStyle = spot; ctx.fillRect(0, 0, W, H);

  for (let i = 0; i < 200; i++) {
    const x = Math.random() * W, y = Math.random() * H, r = Math.random() * 1.8;
    const b = Math.random();
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = b > 0.7
      ? "rgba(255,255,255,0.8)"
      : b > 0.4
      ? "rgba(214,196,160,0.35)"
      : "rgba(201,165,78,0.28)";
    ctx.globalAlpha = 1;
    ctx.fill();
  }
}

function drawSakura(
  ctx: CanvasRenderingContext2D,
  cx: number, cy: number, r: number,
  color: string, rotation: number, alpha: number
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);
  ctx.globalAlpha = alpha;

  for (let i = 0; i < 5; i++) {
    const a  = (i / 5) * Math.PI * 2 - Math.PI / 2;
    const px = Math.cos(a) * r * 0.52, py = Math.sin(a) * r * 0.52;
    ctx.save(); ctx.translate(px, py); ctx.rotate(a + Math.PI / 2);

    ctx.beginPath(); ctx.ellipse(0, 0, r * 0.27, r * 0.45, 0, 0, Math.PI * 2);
    ctx.fillStyle = color; ctx.globalAlpha = alpha * 0.32; ctx.fill();

    ctx.beginPath(); ctx.ellipse(0, 0, r * 0.27, r * 0.45, 0, 0, Math.PI * 2);
    ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.globalAlpha = alpha * 0.8; ctx.stroke();

    ctx.beginPath();
    ctx.arc(-r * 0.07, -r * 0.41, r * 0.07, 0, Math.PI * 2);
    ctx.arc( r * 0.07, -r * 0.41, r * 0.07, 0, Math.PI * 2);
    ctx.fillStyle = color; ctx.globalAlpha = alpha * 0.25; ctx.fill();
    ctx.restore();
  }

  ctx.beginPath(); ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,220,0.95)"; ctx.globalAlpha = alpha; ctx.fill();

  for (let s = 0; s < 5; s++) {
    const sa = (s / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(sa) * r * 0.08, Math.sin(sa) * r * 0.08);
    ctx.lineTo(Math.cos(sa) * r * 0.28, Math.sin(sa) * r * 0.28);
    ctx.strokeStyle = color; ctx.lineWidth = 0.7; ctx.globalAlpha = alpha * 0.5; ctx.stroke();
    ctx.beginPath();
    ctx.arc(Math.cos(sa) * r * 0.3, Math.sin(sa) * r * 0.3, r * 0.04, 0, Math.PI * 2);
    ctx.fillStyle = color; ctx.globalAlpha = alpha * 0.6; ctx.fill();
  }
  ctx.restore();
}

function createPetals(w: number, h: number): Petal[] {
  return Array.from({ length: PETAL_COUNT }, () => ({
    x:     Math.random() * w,
    y:     -20 - Math.random() * h * 0.9,
    vx:    (Math.random() - 0.5) * 1.3,
    vy:    0.5 + Math.random() * 1.2,
    rot:   Math.random() * Math.PI * 2,
    vrot:  (Math.random() - 0.5) * 0.04,
    r:     5 + Math.random() * 8,
    color: SAKURA_COLORS[Math.floor(Math.random() * SAKURA_COLORS.length)],
    sway:  Math.random() * Math.PI * 2,
    ss:    0.012 + Math.random() * 0.018,
    alpha: 0.45 + Math.random() * 0.3,
  }));
}

export function SplashScreen() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  /** SSR/CSR で一致させるため初期は非表示。表示可否は useEffect でのみ決める */
  const [ready, setReady] = useState(false);
  const [fading, setFading] = useState(false);
  const [gone, setGone] = useState(true);
  const bgRef = useRef<HTMLCanvasElement>(null);
  const petalRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number>(0);
  const petalsRef = useRef<Petal[]>([]);
  const respawnRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  // アプリでは表示のあとに画面の高さが変わるので、背景を描き直して下まで埋める
  useEffect(() => {
    if (!ready || gone) return;
    const bg = bgRef.current;
    if (!bg) return;
    const redrawBg = () => drawBackground(bg);
    redrawBg();
    window.addEventListener("resize", redrawBg);
    window.visualViewport?.addEventListener("resize", redrawBg);
    return () => {
      window.removeEventListener("resize", redrawBg);
      window.visualViewport?.removeEventListener("resize", redrawBg);
    };
  }, [ready, gone]);

  useEffect(() => {
    if (!ready || gone) return;

    const canvas = petalRef.current;
    if (!canvas) return;

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reducedMotion) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      petalsRef.current = createPetals(canvas.width, canvas.height);
    };
    resize();
    window.addEventListener("resize", resize);

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let running = true;

    const animate = () => {
      if (!running) return;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      let alive = false;
      for (const p of petalsRef.current) {
        if (p.y > h + 20) continue;
        alive = true;
        p.sway += p.ss;
        p.x += p.vx + Math.sin(p.sway) * 0.65;
        p.y += p.vy;
        p.rot += p.vrot;
        drawSakura(ctx, p.x, p.y, p.r, p.color, p.rot, p.alpha);
      }
      if (!alive) {
        respawnRef.current = setTimeout(() => {
          petalsRef.current = createPetals(canvas.width, canvas.height);
        }, 600);
      }
      rafRef.current = requestAnimationFrame(animate);
    };

    const startId = requestAnimationFrame(() => {
      rafRef.current = requestAnimationFrame(animate);
    });

    return () => {
      running = false;
      cancelAnimationFrame(startId);
      window.removeEventListener("resize", resize);
      cancelAnimationFrame(rafRef.current);
      if (respawnRef.current) clearTimeout(respawnRef.current);
    };
  }, [ready, gone]);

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
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(10px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes fadeIn {
          from { opacity: 0; }
          to   { opacity: 1; }
        }
        @keyframes spCtaIridescent {
          0%, 100% { background-position: 8% 42%; }
          50% { background-position: 92% 58%; }
        }
        @keyframes spCtaShine {
          0%, 100% { transform: translateX(-120%) skewX(-12deg); opacity: 0; }
          12% { opacity: 1; }
          28% { transform: translateX(120%) skewX(-12deg); opacity: 0; }
        }
        .sp-top-bar { animation: fadeIn 0.55s ease-out 0.1s both; }
        .sp-top-guide:hover { opacity: 0.88; }
        .sp-top-guide:active { transform: scale(0.98); }
        .sp-top-login:hover { filter: brightness(1.02); }
        .sp-top-login:active { transform: scale(0.98); }
        .sp-eyebrow { animation: fadeUp 0.8s ease-out 0.2s both; }
        .sp-title   { animation: fadeUp 0.9s ease-out 0.5s both; }
        .sp-sub     { animation: fadeUp 0.8s ease-out 0.8s both; }
        .sp-divider { animation: fadeIn 0.6s ease-out 1.0s both; }
        .sp-cards   { animation: fadeUp 0.8s ease-out 1.1s both; }
        .sp-links   { animation: fadeIn 0.6s ease-out 1.8s both; }
        .sp-trust   { animation: fadeIn 0.65s ease-out 2.05s both; }
        .sp-town    { animation: spTownRise 1.2s ease-out 0.4s both; }
        @keyframes spTownRise {
          from { opacity: 0; transform: translateY(16px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .sp-trust-text {
          min-width: 0;
          flex: 1;
          overflow: hidden;
        }
        .sp-trust-title,
        .sp-trust-sub {
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          max-width: 100%;
        }
        .sp-cta-row {
          display: grid;
          grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr);
          align-items: stretch;
          gap: 10px;
          width: 100%;
          max-width: 560px;
        }
        .sp-cta-primary,
        .sp-cta-secondary {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          width: 100%;
          min-width: 0;
          border-radius: 10px;
          line-height: 1.3;
          cursor: pointer;
          box-sizing: border-box;
          transition: opacity 0.15s ease, transform 0.15s ease;
        }
        .sp-cta-primary {
          position: relative;
          isolation: isolate;
          overflow: hidden;
          min-height: 50px;
          padding: 12px 16px;
          font-size: 14px;
          border: none;
          font-weight: 600;
          color: #0f2744;
          text-shadow: 0 1px 0 rgba(255,255,255,0.55);
          background: linear-gradient(
            118deg,
            #dff6ff 0%,
            #fde8f8 16%,
            #fff9e6 32%,
            #e6ffef 48%,
            #ebe9ff 64%,
            #d4f8ff 80%,
            #fff5f0 100%
          );
          background-size: 240% 240%;
          animation: spCtaIridescent 9s ease-in-out infinite;
          box-shadow:
            0 2px 16px rgba(120, 200, 255, 0.35),
            0 1px 0 rgba(255,255,255,0.9) inset,
            0 0 0 1px rgba(255,255,255,0.65);
        }
        .sp-cta-primary-front {
          position: relative;
          z-index: 2;
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: center;
          gap: 8px;
          row-gap: 4px;
          min-width: 0;
          width: 100%;
        }
        .sp-cta-primary::after {
          content: "";
          position: absolute;
          inset: -20% -60%;
          z-index: 1;
          background: linear-gradient(
            105deg,
            transparent 0%,
            rgba(255,255,255,0) 42%,
            rgba(255,255,255,0.75) 50%,
            rgba(255,255,255,0) 58%,
            transparent 100%
          );
          animation: spCtaShine 4.5s ease-in-out infinite;
          pointer-events: none;
          mix-blend-mode: soft-light;
        }
        .sp-cta-primary .sp-cta-icon {
          color: #0f2744;
          filter: drop-shadow(0 1px 0 rgba(255,255,255,0.6));
        }
        .sp-cta-primary:active,
        .sp-cta-secondary:active { transform: scale(0.98); }
        .sp-cta-primary:hover {
          filter: brightness(1.05) saturate(1.08);
          box-shadow:
            0 4px 22px rgba(130, 210, 255, 0.45),
            0 1px 0 rgba(255,255,255,0.95) inset,
            0 0 0 1px rgba(255,255,255,0.75);
        }
        .sp-cta-secondary:hover { opacity: 0.92; }
        @media (prefers-reduced-motion: reduce) {
          .sp-cta-primary {
            animation: none;
            background-position: 50% 50%;
          }
          .sp-cta-primary::after { animation: none; opacity: 0; }
          .sp-trust { animation: none; opacity: 1; }
          .sp-card:hover .sp-card-icon-wrap { transform: none; }
        }
        .sp-cta-secondary {
          min-height: 44px;
          padding: 9px 12px;
          font-size: 13px;
          font-weight: 500;
          color: #2a2a3a;
          background: rgba(255,255,255,0.96);
          border: 1px solid rgba(195,195,215,0.95);
        }
        .sp-cta-icon { flex-shrink: 0; }
        @media (max-width: 480px) {
          .sp-cta-row {
            grid-template-columns: 1fr;
            max-width: 320px;
            gap: 8px;
          }
          .sp-cta-primary {
            min-height: 48px;
            font-size: 13px;
            padding: 12px 14px;
            gap: 6px;
            flex-wrap: nowrap;
          }
          .sp-cta-primary-front { flex-wrap: nowrap; gap: 6px; }
          .sp-cta-secondary {
            min-height: 42px;
            font-size: 12px;
            padding: 10px 12px;
          }
        }
        .sp-card:hover {
          background: #ffffff !important;
          transform: translateY(-2px);
          box-shadow: 0 8px 28px rgba(15, 23, 42, 0.08) !important;
        }
        .sp-card:active { transform: translateY(0) scale(0.98); }
        .sp-card-icon-wrap {
          width: 48px;
          height: 48px;
          border-radius: 9999px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          border: 1px solid rgba(255, 255, 255, 0.75);
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.85),
            0 3px 14px rgba(15, 23, 42, 0.07);
          transition: box-shadow 0.2s ease, transform 0.2s ease;
        }
        .sp-card:hover .sp-card-icon-wrap {
          box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.95),
            0 5px 18px rgba(15, 23, 42, 0.1);
          transform: scale(1.04);
        }
        .sp-card-icon-wrap--sky {
          background: linear-gradient(150deg, #effbff 0%, #f5feff 42%, #eefcfb 100%);
          color: #06b6d4;
        }
        .sp-card-icon-wrap--warm {
          background: linear-gradient(150deg, #fffbf5 0%, #fff7ed 40%, #ffedd5 100%);
          color: #f97316;
        }
        .sp-card-icon-wrap--leaf {
          background: linear-gradient(150deg, #f7fef9 0%, #f0fdf4 48%, #ecfdf3 100%);
          color: #22c55e;
        }
        .sp-card-icon-wrap svg {
          filter: drop-shadow(0 1px 0 rgba(255, 255, 255, 0.55));
        }
        .sp-card-cta {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 4px;
          margin-top: 4px;
          padding: 8px 14px;
          border-radius: 9999px;
          font-size: 11px;
          font-weight: 600;
          line-height: 1.2;
          border: 1px solid transparent;
          background: transparent;
          transition: border-color 0.15s ease, color 0.15s ease, gap 0.15s ease;
        }
        .sp-card:hover .sp-card-cta { gap: 6px; }
        .sp-card-cta--mint {
          border-color: #9bc4a8;
          color: #2a6b45;
        }
        .sp-card-cta--cream {
          border-color: #d4c4a8;
          color: #8a7038;
        }
        .sp-mobile-only  { display: none; }
        .sp-desktop-only { display: inline; }
        @media (max-width: 560px) {
          .sp-mobile-only  { display: inline; }
          .sp-desktop-only { display: none; }
          .sp-content { padding: 0 12px !important; }
          .sp-cards   { gap: 6px !important; }
          .sp-card    { padding: 14px 8px !important; }
          .sp-card-title { font-size: 10px !important; }
          .sp-card-desc  { font-size: 9px !important; }
          .sp-card-cta   { font-size: 9px !important; padding: 6px 10px !important; }
          .sp-card-icon-wrap { width: 40px !important; height: 40px !important; }
          .sp-trust-cell { padding: 6px 4px !important; gap: 4px !important; }
          .sp-trust-title { font-size: 9px !important; }
          .sp-trust-sub { font-size: 7px !important; line-height: 1.25 !important; letter-spacing: -0.02em !important; }
          .sp-trust-icon { width: 17px !important; height: 17px !important; }
          .sp-top-bar { gap: 6px !important; right: max(8px, env(safe-area-inset-right)) !important; }
          .sp-top-bar .sp-top-guide { font-size: 11px !important; }
          .sp-top-bar .sp-top-login { font-size: 11px !important; padding: 5px 10px !important; }
        }

        /* ── おしゃれに：深い緑と金 ── */
        .sp-cta-primary {
          color: #f6ebc8 !important;
          text-shadow: none !important;
          background: linear-gradient(180deg, #245a3e 0%, #173f2c 100%) !important;
          animation: none !important;
          border: 1px solid rgba(217, 188, 110, 0.85) !important;
          box-shadow: 0 8px 22px rgba(23, 63, 44, 0.28), inset 0 1px 0 rgba(255,255,255,0.12) !important;
          letter-spacing: 0.06em;
        }
        .sp-cta-primary .sp-cta-icon { color: #e6cd8f !important; filter: none !important; }
        .sp-cta-primary::after { mix-blend-mode: normal !important; opacity: .35; }
        .sp-cta-primary:hover { filter: brightness(1.06) !important; }
        .sp-cta-secondary {
          color: #4a463e !important;
          background: #ffffff !important;
          border: 1px solid rgba(201,165,78,0.45) !important;
          letter-spacing: 0.06em;
        }
        .sp-card-cta--mint, .sp-card-cta--cream { border-color: rgba(201,165,78,.55) !important; color: #1f5e3a !important; }
        .sp-card-icon-wrap--sky  { background: #eaf2f4 !important; color: #2f6f8a !important; }
        .sp-card-icon-wrap--warm { background: #fbefdd !important; color: #b0701c !important; }
        .sp-card-icon-wrap--leaf { background: #e6f3ea !important; color: #2f7d4e !important; }
        .sp-top-guide { color: #8a6a2e !important; }
        .sp-top-login { border-color: rgba(201,165,78,.55) !important; color: #1d3a2b !important; }
        @media (max-width: 560px) {
          .sp-card    { padding: 16px 8px 14px !important; gap: 8px !important; }
          .sp-card-title { font-size: 12.5px !important; }
          .sp-card-desc  { font-size: 10.5px !important; line-height: 1.55 !important; }
          .sp-card-cta   { font-size: 11px !important; padding: 5px 14px !important; }
          .sp-card-icon-wrap { width: 42px !important; height: 42px !important; }
          .sp-trust-cell { padding: 9px 6px !important; gap: 5px !important; align-items: center !important; }
          .sp-trust-title { font-size: 10.5px !important; white-space: normal !important; line-height: 1.3 !important; }
          .sp-trust-sub { display: none !important; }
          .sp-trust-icon { width: 18px !important; height: 18px !important; }
          .sp-top-bar .sp-top-guide { font-size: 12px !important; }
          .sp-top-bar .sp-top-login { font-size: 12px !important; padding: 6px 12px !important; }
        }

        /* ── 仕上げ：見出しの金の光・カードの金の線・英字の小見出し ── */
        .sp-title { position: relative; overflow: hidden; padding: 4px 8px; }
        .sp-title::after {
          content: ""; position: absolute; inset: 0 auto 0 0; width: 30%;
          background: linear-gradient(90deg, rgba(240,214,150,0) 0%, rgba(240,214,150,.5) 50%, rgba(240,214,150,0) 100%); filter: blur(6px);
          transform: translateX(-140%) skewX(-14deg); pointer-events: none; mix-blend-mode: screen;
          animation: spTitleShine 1.6s cubic-bezier(.4,0,.2,1) 1.7s both;
        }
        @keyframes spTitleShine { 0% { transform: translateX(-140%) skewX(-14deg); opacity: 0; } 15% { opacity: 1; } 100% { transform: translateX(320%) skewX(-14deg); opacity: 0; } }
        .sp-card { position: relative; }
        .sp-card::before {
          content: ""; position: absolute; top: 0; left: 50%; width: 34px; height: 2px; transform: translateX(-50%);
          background: linear-gradient(90deg, rgba(201,165,78,0), #c9a54e, rgba(201,165,78,0)); border-radius: 2px;
        }
        .sp-card::after {
          content: ""; position: absolute; top: -3px; left: 50%; width: 6px; height: 6px; transform: translateX(-50%) rotate(45deg);
          background: #fffdf7; border: 1px solid #c9a54e;
        }
        .sp-card-kicker { display: block; font-size: 8.5px; letter-spacing: .22em; color: #a8873f; font-weight: 600; margin-bottom: -4px; white-space: nowrap; }
        @media (max-width: 560px) { .sp-card-kicker { font-size: 7.5px; letter-spacing: .14em; } }
        @media (prefers-reduced-motion: reduce) { .sp-title::after { animation: none; display: none; } }

        /* 明るく：町の絵をうすく */
        .sp-town { opacity: .7; }

        /* マスコット */
        .sp-mascot-row { display: flex; align-items: center; justify-content: center; gap: 8px; margin-bottom: -4px; }
        .sp-mascot { width: 64px; height: 64px; object-fit: contain; animation: spBob 3.2s ease-in-out 1.2s infinite; transform-origin: 50% 100%; }
        @keyframes spBob { 0%,100% { transform: translateY(0) rotate(0); } 50% { transform: translateY(-4px) rotate(-3deg); } }
        .sp-bubble { position: relative; background: #fff; border: 1px solid rgba(201,165,78,.45); border-radius: 14px; padding: 6px 11px; font-size: 12px; line-height: 1.45; color: #1d3a2b; font-weight: 600; text-align: left; box-shadow: 0 4px 12px rgba(160,130,70,.12); }
        .sp-bubble::before { content: ""; position: absolute; left: -6px; top: 50%; width: 10px; height: 10px; background: #fff; border-left: 1px solid rgba(201,165,78,.45); border-bottom: 1px solid rgba(201,165,78,.45); transform: translateY(-50%) rotate(45deg); }
        @media (prefers-reduced-motion: reduce) { .sp-mascot { animation: none; } }
        @media (max-height: 720px) { .sp-content { margin-top: 36px !important; gap: 12px !important; } .sp-mascot { width: 50px; height: 50px; } .sp-bubble { font-size: 11px; padding: 5px 9px; } }

        /* ── 金の光沢 ── */
        .sp-gold {
          position: absolute; inset: 0; z-index: 1; pointer-events: none;
          background:
            radial-gradient(120% 70% at 85% 0%, rgba(232,200,120,.34) 0%, rgba(232,200,120,0) 60%),
            radial-gradient(110% 60% at 0% 100%, rgba(222,186,110,.30) 0%, rgba(222,186,110,0) 62%),
            linear-gradient(125deg, rgba(246,226,170,.30) 0%, rgba(255,251,240,0) 38%, rgba(240,214,150,.22) 62%, rgba(255,251,240,0) 82%, rgba(236,206,140,.28) 100%),
            url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .55 0 0 0 0 .45 0 0 0 0 .25 0 0 0 .09 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
          /* 最後は和紙のようなごく薄いムラ（前は金の細かい点を敷きつめていて、うるさく見えた） */
          background-size: auto, auto, auto, 160px 160px;
        }
        .sp-gold-sheen {
          position: absolute; inset: -20% -60%; z-index: 1; pointer-events: none;
          background: linear-gradient(115deg, rgba(255,255,255,0) 40%, rgba(255,232,180,.7) 47%, rgba(255,250,235,.9) 50%, rgba(255,232,180,.7) 53%, rgba(255,255,255,0) 60%);
          animation: spSheen 10s ease-in-out 1.2s infinite;
          mix-blend-mode: soft-light;
        }
        @keyframes spSheen { 0% { transform: translateX(-45%); } 55%, 100% { transform: translateX(45%); } }
        @media (prefers-reduced-motion: reduce) { .sp-gold-sheen { animation: none; opacity: 0; } }
      `}</style>

      <div
        style={{
          position: "fixed", inset: 0, zIndex: 9999,
          // canvas が描かれる前や高さが変わった直後も、下のページが透けないように
          background:
            "linear-gradient(135deg, #FFFEFB 0%, #FFFAF2 35%, #FFFDF9 60%, #FDF7EC 100%)",
          display: "flex", flexDirection: "column",
          alignItems: "center", justifyContent: "center",
          overflow: "hidden",
          opacity: fading ? 0 : 1,
          transition: `opacity ${FADE_MS}ms ease`,
          pointerEvents: fading ? "none" : "auto",
        }}
      >
        {/* Layer 1: background canvas */}
        <canvas
          ref={bgRef}
          style={{ position: "absolute", inset: 0, zIndex: 1, width: "100%", height: "100%", pointerEvents: "none" }}
        />

        {/* Layer 1.5: 下に淡いまち並み（空いた所をやわらかく埋める） */}
        {/* 金の光沢（ななめの金色・ゆっくり流れる光の帯・細かい金の粒） */}
        <div className="sp-gold" aria-hidden />
        <div className="sp-gold-sheen" aria-hidden />

        <SplashTownscape />

        {/* Layer 2: sakura petal canvas */}
        <canvas
          ref={petalRef}
          style={{ position: "absolute", inset: 0, zIndex: 2, width: "100%", height: "100%", pointerEvents: "none" }}
        />

        {/* Top-right: 使い方ガイド + ログイン */}
        <div
          className="sp-top-bar"
          style={{
            position: "absolute",
            top: "max(10px, env(safe-area-inset-top))",
            right: "max(12px, env(safe-area-inset-right))",
            zIndex: 4,
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <button
            type="button"
            onClick={() => navigate("/guide")}
            className="sp-top-guide"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 4,
              margin: 0,
              padding: "4px 0",
              border: "none",
              background: "transparent",
              cursor: "pointer",
              fontSize: 12,
              fontWeight: 500,
              color: "#8a7038",
              letterSpacing: "0.02em",
              transition: "opacity 0.15s ease, transform 0.15s ease",
            }}
            aria-label="使い方ガイド（読みもの・街ガイド）"
          >
            <CircleHelp size={15} strokeWidth={1.35} aria-hidden style={{ flexShrink: 0, opacity: 0.92 }} />
            使い方ガイド
          </button>
          <button
            type="button"
            className="sp-top-login"
            onClick={() => navigate("/auth?next=/")}
            style={{
              padding: "6px 14px",
              borderRadius: 9999,
              fontSize: 12,
              fontWeight: 500,
              color: "#2a3440",
              background: "rgba(255,255,255,0.98)",
              border: "1px solid rgba(200,200,215,0.95)",
              cursor: "pointer",
              boxShadow: "0 1px 3px rgba(15,23,42,0.06)",
              whiteSpace: "nowrap",
              transition: "filter 0.15s ease, transform 0.15s ease",
            }}
            aria-label="ログイン"
          >
            ログイン
          </button>
        </div>

        {/* Layer 3: content — slightly above center for visual balance */}
        <div
          className="sp-content"
          style={{
            position: "relative", zIndex: 3,
            display: "flex", flexDirection: "column",
            alignItems: "center", gap: 16,
            width: "100%", maxWidth: 600,
            padding: "0 24px",
            marginTop: "-4vh",
          }}
        >
          {/* 1. Eyebrow */}
          {/* マスコットとふきだし（とっつきやすく） */}
          <div className="sp-eyebrow sp-mascot-row" aria-hidden>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/organizer/games/hub-mascot-stamp.png" alt="" className="sp-mascot" />
            <span className="sp-bubble">ようこそ！<br />まちを歩いてみよう</span>
          </div>

          {/* 2. Title */}
          <h1
            className="sp-title"
            style={{
              fontSize: "clamp(22px, 4vw, 30px)", fontWeight: 600, margin: 0,
              fontFamily: "var(--font-noto-serif-jp, var(--font-heading, serif))",
              color: "#1d3a2b", textAlign: "center", lineHeight: 1.5, letterSpacing: "0.08em",
            }}
          >
            まちの出来事に、出会う。
          </h1>

          {/* 3. Sub */}
          <p className="sp-sub" style={{ fontSize: 13.5, color: "#4a463e", lineHeight: 1.9, margin: 0, textAlign: "center", letterSpacing: "0.03em" }}>
            イベントを探したい人も、募集を見たい人も、<br />活動をはじめたい人も、ここから
          </p>

          {/* 4. Divider */}
          <div className="sp-divider" aria-hidden style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span style={{ width: 44, height: 1, background: "linear-gradient(to left, #c9a54e, rgba(201,165,78,0))" }} />
            <span style={{ width: 6, height: 6, transform: "rotate(45deg)", border: "1px solid #c9a54e" }} />
            <span style={{ width: 44, height: 1, background: "linear-gradient(to right, #c9a54e, rgba(201,165,78,0))" }} />
          </div>

          {/* 5. Role cards */}
          <div
            className="sp-cards"
            style={{
              display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
              gap: 10, width: "100%", alignItems: "stretch",
            }}
          >
            {WELCOME_ROLE_CARDS.map((card) => {
              const { Icon, iconAccent } = card;
              const ctaClass =
                iconAccent === "warm"
                  ? "sp-card-cta sp-card-cta--cream"
                  : "sp-card-cta sp-card-cta--mint";
              const iconWrapClass =
                iconAccent === "warm"
                  ? "sp-card-icon-wrap sp-card-icon-wrap--warm"
                  : iconAccent === "leaf"
                    ? "sp-card-icon-wrap sp-card-icon-wrap--leaf"
                    : "sp-card-icon-wrap sp-card-icon-wrap--sky";
              return (
                <button
                  key={card.href}
                  type="button"
                  className="sp-card"
                  onClick={() => navigate(card.href)}
                  style={{
                    background: "#ffffff",
                    border: "1px solid rgba(201, 165, 78, 0.32)",
                    borderRadius: 18,
                    padding: "18px 12px",
                    textAlign: "center",
                    cursor: "pointer",
                    transition: "background 0.2s, transform 0.15s, box-shadow 0.2s",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 10,
                    boxShadow: "0 6px 22px rgba(160, 130, 70, 0.09)",
                    minHeight: 0,
                  }}
                >
                  <div className={iconWrapClass} aria-hidden>
                    <Icon strokeWidth={1.75} size={22} />
                  </div>
                  <span className="sp-card-kicker" aria-hidden>{CARD_KICKERS[card.href] ?? ""}</span>
                  <span className="sp-card-title" style={{ fontSize: 13, fontWeight: 600, color: "#1d3a2b", lineHeight: 1.35, letterSpacing: "0.04em", fontFamily: "var(--font-noto-serif-jp, serif)" }}>
                    <span className="sp-desktop-only">{card.title}</span>
                    <span className="sp-mobile-only">{card.mobileTitle}</span>
                  </span>
                  <span
                    className="sp-card-desc"
                    style={{
                      fontSize: 10.5,
                      color: "#6c675a",
                      lineHeight: 1.55,
                      flexGrow: 1,
                      textWrap: "pretty",
                    }}
                  >
                    <span className="sp-desktop-only">{card.desc}</span>
                    <span className="sp-mobile-only">{card.mobileDesc}</span>
                  </span>
                  <span className={ctaClass}>
                    <span className="sp-desktop-only">{card.buttonLabel}</span>
                    <span className="sp-mobile-only">{CARD_SHORT_CTA[card.href] ?? "ひらく"}</span>
                    <ArrowRight size={12} strokeWidth={2.5} aria-hidden />
                  </span>
                </button>
              );
            })}
          </div>

          {/* 6. Footer CTAs（主＝虹彩グラデ・副＝白枠） */}
          <div className="sp-links sp-cta-row">
            <button
              type="button"
              className="sp-cta-primary"
              onClick={() => navigate("/")}
            >
              <span className="sp-cta-primary-front">
                <Sparkles className="sp-cta-icon" size={16} strokeWidth={2} aria-hidden />
                まずはイベントを見てみる
                <ArrowRight className="sp-cta-icon" size={16} strokeWidth={2} aria-hidden />
              </span>
            </button>
            <button type="button" className="sp-cta-secondary" onClick={dismiss}>
              あとで決める
            </button>
          </div>

          {/* 7. 特長バナー（安心・地域・かんたん） */}
          <aside
            className="sp-trust"
            aria-label="MachiGlyphの特長"
            style={{
              width: "100%",
              maxWidth: "min(100%, 600px)",
              alignSelf: "center",
              marginTop: 4,
              background: "rgba(255, 255, 255, 0.92)",
              borderRadius: 14,
              boxShadow: "0 2px 16px rgba(15, 23, 42, 0.045), 0 1px 0 rgba(255, 255, 255, 0.85) inset",
              border: "1px solid rgba(235, 238, 245, 0.98)",
              display: "flex",
              alignItems: "stretch",
              overflow: "hidden",
            }}
          >
            {(
              [
                {
                  Icon: ShieldCheck,
                  title: "安心・安全",
                  sub: "運営確認で安心してお使いいただけます",
                },
                {
                  Icon: Users,
                  title: "地域を応援",
                  sub: "まちの活動を見つけてつながれます",
                },
                {
                  Icon: Heart,
                  title: "かんたん操作",
                  sub: "シンプルな操作ですぐ使えます",
                },
              ] as const
            ).map((item, idx) => (
              <Fragment key={item.title}>
                {idx > 0 ? (
                  <div
                    aria-hidden
                    style={{
                      width: 1,
                      flexShrink: 0,
                      alignSelf: "stretch",
                      background: "#eceef2",
                      margin: "8px 0",
                    }}
                  />
                ) : null}
                <div
                  className="sp-trust-cell"
                  style={{
                    flex: 1,
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 7,
                    padding: "9px 8px",
                    minWidth: 0,
                  }}
                >
                  <item.Icon
                    className="sp-trust-icon"
                    size={19}
                    strokeWidth={1.35}
                    aria-hidden
                    color="#2f7d4e"
                    style={{ flexShrink: 0, opacity: 0.95 }}
                  />
                  <div className="sp-trust-text" style={{ textAlign: "left" }}>
                    <p
                      className="sp-trust-title"
                      title={item.title}
                      style={{
                        margin: 0,
                        fontSize: 10.5,
                        fontWeight: 600,
                        lineHeight: 1.25,
                        color: "#3d3d4a",
                        letterSpacing: "0.01em",
                      }}
                    >
                      {item.title}
                    </p>
                    <p
                      className="sp-trust-sub"
                      title={item.sub}
                      style={{
                        margin: "2px 0 0",
                        fontSize: 8,
                        fontWeight: 400,
                        lineHeight: 1.25,
                        color: "#6f6f7a",
                        letterSpacing: "-0.01em",
                      }}
                    >
                      {item.sub}
                    </p>
                  </div>
                </div>
              </Fragment>
            ))}
          </aside>
        </div>
      </div>
    </>
  );
}
