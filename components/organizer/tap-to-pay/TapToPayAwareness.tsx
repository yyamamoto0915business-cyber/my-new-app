"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useTapToPay } from "@/components/organizer/tap-to-pay/useTapToPay";

const SEEN_KEY = "mg-ttp-awareness-seen";

/**
 * iPhone のタッチ決済が使えることを、対象の主催者に一度だけ全画面で知らせる（Apple の決まり 3.1〜3.3・6.2）。
 * アプリの中で、この iPhone が対応していて、売上の受け取りが済んでいる人だけ。
 * TODO: 公開前に Apple の Marketing Toolkit の「Hero」バナーの画像に差しかえる（自作の絵は使えない）
 */
export function TapToPayAwareness() {
  const { state, config, inApp } = useTapToPay();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!inApp || !config?.organizer || !config.chargesReady) return;
    if (state.phase === "unknown" || state.phase === "unsupported" || state.phase === "os_update") return;
    try {
      if (window.localStorage.getItem(SEEN_KEY) === "1") return;
    } catch {
      return;
    }
    setOpen(true);
  }, [inApp, config, state.phase]);

  function close() {
    try {
      window.localStorage.setItem(SEEN_KEY, "1");
    } catch {
      /* 次にまた出るだけ */
    }
    setOpen(false);
  }

  if (!open) return null;
  const ready = state.phase === "ready";
  return (
    <div className="fixed inset-0 z-[300] flex flex-col bg-[#f7f6f1]" role="dialog" aria-modal="true" aria-labelledby="ttp-aware-title">
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-7 pt-[calc(24px+env(safe-area-inset-top,0px))] text-center">
        <p className="text-[12px] font-bold tracking-[0.18em] text-[#b0913f]">NEW</p>
        <h2 id="ttp-aware-title" className="mt-2 text-[26px] font-bold leading-snug text-[#163828]">
          iPhone のタッチ決済が
          <br />
          使えるようになりました
        </h2>
        <p className="mt-4 max-w-[340px] text-[14.5px] leading-relaxed text-[#4a5a4f]">
          専用の機械がなくても、この iPhone だけで、お客様のカードや Apple Pay などのタッチ決済を受け取れます。
        </p>
      </div>
      <div className="shrink-0 px-6 pb-[calc(20px+env(safe-area-inset-bottom,0px))]">
        <div className="mx-auto flex max-w-[420px] flex-col gap-2">
          <Link
            href={ready ? "/organizer/pos" : "/organizer/settings/tap-to-pay"}
            onClick={close}
            className="flex h-12 items-center justify-center rounded-[14px] bg-[#1f7a4a] text-[15px] font-bold text-white"
          >
            {ready ? "レジで使ってみる" : "有効にする"}
          </Link>
          <button type="button" onClick={close} className="h-11 text-[14px] font-bold text-[#5f6d64]">
            あとで
          </button>
        </div>
      </div>
    </div>
  );
}
