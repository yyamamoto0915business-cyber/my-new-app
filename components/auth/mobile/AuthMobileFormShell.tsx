"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Tab = "login" | "signup";

type Props = {
  tab: Tab;
  switchTab: (tab: Tab) => void;
  children: ReactNode;
};

/** 下のナビの分の余白（ナビ高さ + 余白 + safe-area） */
const MOBILE_BOTTOM_CLEARANCE = "calc(24px + env(safe-area-inset-bottom, 0px))";

const SERIF = "var(--font-noto-serif-jp, 'Shippori Mincho', serif)";

/**
 * スマホのログイン・新規登録の外枠：明朝の見出し・金の飾り・切りかえ。
 * はじめの画面と同じ、生成りと金・深い緑で。
 */
export function AuthMobileFormShell({ tab, switchTab, children }: Props) {
  const isLogin = tab === "login";

  return (
    <section
      className="relative z-10 w-full px-4 pt-2"
      style={{ paddingBottom: MOBILE_BOTTOM_CLEARANCE }}
      aria-label={isLogin ? "ログインフォーム" : "新規登録フォーム"}
    >
      <div className="mx-auto w-full max-w-[420px]">
        <header className="relative mx-auto mt-[8vh] max-w-[300px] rounded-[18px] bg-white/80 px-4 py-2 text-center shadow-[0_6px_22px_rgba(60,90,60,0.10)] backdrop-blur-[6px]">
          <h1 className="text-[20px] font-semibold leading-tight tracking-[0.1em] text-[#1d3a2b]" style={{ fontFamily: SERIF }}>
            {isLogin ? "おかえりなさい" : "はじめまして"}
          </h1>
          <div className="mx-auto mt-1 flex items-center justify-center gap-2.5" aria-hidden>
            <span className="h-px w-10 bg-gradient-to-l from-[#c9a54e] to-transparent" />
            <span className="h-1.5 w-1.5 rotate-45 border border-[#c9a54e]" />
            <span className="h-px w-10 bg-gradient-to-r from-[#c9a54e] to-transparent" />
          </div>
          <p className="mt-1 text-[12px] leading-snug text-[#5a5648]">
            {isLogin ? "ログインして、続きからどうぞ" : "無料で登録して、まちの出来事に出会おう"}
          </p>
        </header>

        {/* ログイン｜はじめて利用する */}
        <div className="mt-4 grid grid-cols-2 gap-1 rounded-full border border-[#e6dcc4] bg-white/90 p-1" role="tablist">
          {(
            [
              ["login", "ログイン"],
              ["signup", "はじめて利用する"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => switchTab(id)}
              className={cn(
                "h-10 rounded-full text-[14px] font-bold transition-colors",
                tab === id ? "bg-[#1f4a35] text-[#f6ebc8] shadow-sm" : "text-[#5a5648]",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="mt-4 rounded-[22px] border border-[#ece3cf] bg-white/95 p-4 shadow-[0_8px_26px_rgba(120,95,40,0.08)]">
          {children}
        </div>
      </div>
    </section>
  );
}
