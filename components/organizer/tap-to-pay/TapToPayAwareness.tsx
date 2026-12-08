"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useTapToPay } from "@/components/organizer/tap-to-pay/useTapToPay";

const SEEN_KEY = "mg-ttp-awareness-seen";

/**
 * iPhone のタッチ決済が使えることを、対象の主催者に一度だけ全画面で知らせる（Apple の決まり 3.1〜3.3・6.2）。
 * アプリの中で、この iPhone が対応していて、売上の受け取りが済んでいる人だけ。
 * 絵は Apple の Marketing Toolkit の In-App Banner「Hero」（iPhone_to_Card・9x16・ja-JP）をそのまま使う（自作の絵は使えない）。
 * 絵の中の「[Partner Button]」の場所に、こちらのボタンを重ねる（位置は元の絵 2160x3840 の x216-948・y2868-3084 から）。
 */
export function TapToPayAwareness() {
  const { state, config, inApp } = useTapToPay();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!inApp || !config?.organizer || config.posAllowed === false || !config.chargesReady) return;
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
  return <TapToPayHero ready={state.phase === "ready"} onClose={close} />;
}

/** Apple の Hero の絵＋こちらのボタン（見た目だけ） */
export function TapToPayHero({ ready, onClose }: { ready: boolean; onClose: () => void }) {
  const close = onClose;
  return (
    <div
      className="fixed inset-0 z-[300] flex flex-col items-center overflow-y-auto bg-white pt-[env(safe-area-inset-top,0px)] pb-[calc(8px+env(safe-area-inset-bottom,0px))]"
      role="dialog"
      aria-modal="true"
      aria-label="iPhone のタッチ決済"
    >
      <div className="relative w-full max-w-[min(100%,calc((100dvh-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px)-56px)*9/16))] shrink-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/tap-to-pay/hero-card-9x16-ja.jpg"
          alt="iPhone のタッチ決済。物理的なデビットカードやクレジットカードも。Apple Pay や様々なデジタルウォレットも。iPhone で対応できます。"
          width={1080}
          height={1920}
          className="block h-auto w-full select-none"
          draggable={false}
        />
        <Link
          href={ready ? "/organizer/pos" : "/organizer/settings/tap-to-pay"}
          onClick={close}
          className="absolute left-[9.4%] top-[74.2%] flex h-[6.6%] w-[35.8%] items-center justify-center rounded-full bg-[#1f7a4a] text-[clamp(13px,3.9vw,17px)] font-bold text-white shadow-[0_0_0_4px_#fff]"
        >
          {ready ? "レジで使ってみる" : "有効にする"}
        </Link>
        <button
          type="button"
          onClick={close}
          aria-label="閉じる"
          className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/[0.06] text-[18px] leading-none text-[#333]"
        >
          ×
        </button>
      </div>
      <button type="button" onClick={close} className="mt-1 h-11 shrink-0 px-6 text-[14px] font-bold text-[#5f6d64]">
        あとで
      </button>
    </div>
  );
}
