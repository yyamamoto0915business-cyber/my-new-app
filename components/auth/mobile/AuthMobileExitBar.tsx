"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requiresAuth } from "@/lib/auth-utils";

/**
 * スマホのログイン画面の上の帯：ログインせずに見て回れる所へ戻る入口。
 * 前は、ログインしていないときにマイページなどを押してこの画面に来ると、まちの情報・みんなの投稿へ戻れなかった。
 */
export function AuthMobileExitBar() {
  const router = useRouter();

  const goBack = () => {
    // 直前の画面がログインなしで見られる所なら戻る（ログインが要る画面に戻ると、またこの画面に来てしまう）
    try {
      if (document.referrer) {
        const ref = new URL(document.referrer);
        if (ref.origin === window.location.origin && !ref.pathname.startsWith("/auth") && !requiresAuth(ref.pathname)) {
          router.back();
          return;
        }
      }
    } catch {
      /* 戻り先が分からないときは、まちの情報へ */
    }
    if (window.history.length > 1 && !document.referrer) {
      router.back();
      return;
    }
    router.push("/");
  };

  return (
    <div className="relative z-[11] flex items-center gap-2 px-3 pb-1 pt-[max(10px,env(safe-area-inset-top))] min-[1100px]:hidden">
      <button
        type="button"
        onClick={goBack}
        aria-label="もどる"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#e6dcc4] bg-white/90 text-[#1d3a2b] active:bg-[#f7f1e4]"
      >
        <ArrowLeft className="h-[18px] w-[18px]" aria-hidden />
      </button>
      <Link href="/" className="mx-auto flex items-center gap-1.5 pr-12 text-[15px] tracking-[0.08em] text-[#1d3a2b]" style={{ fontFamily: "var(--font-noto-serif-jp, serif)" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/machiglyph_mark.png" alt="" className="h-6 w-6" />
        MachiGlyph
      </Link>
    </div>
  );
}
