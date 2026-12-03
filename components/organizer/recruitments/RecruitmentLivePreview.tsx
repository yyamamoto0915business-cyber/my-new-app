"use client";

import { useEffect, useRef, useState } from "react";
import { Smartphone } from "lucide-react";
import type { VolunteerRoleWithEvent } from "@/lib/volunteer-utils";
import { RECRUITMENT_PREVIEW_MESSAGE } from "@/lib/recruitment-preview";

const FRAME_W = 390;
const FRAME_H = 780;

/**
 * 作成画面（PC）の右：公開したときの見た目を、スマホの枠でそのまま見せる。
 * 枠の中は /listing-preview/recruitment（公開ページと同じ部品）。入力が変わるたびに送りなおす。
 */
export function RecruitmentLivePreview({
  role,
  progress,
}: {
  role: VolunteerRoleWithEvent;
  progress?: { filled: number; total: number };
}) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.82);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      if ((e.data as { type?: string } | null)?.type === `${RECRUITMENT_PREVIEW_MESSAGE}:ready`) setReady(true);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  // 入力が変わったら少し待って送る（打つたびに描き直さない）
  useEffect(() => {
    if (!ready) return;
    const t = window.setTimeout(() => {
      ref.current?.contentWindow?.postMessage({ type: RECRUITMENT_PREVIEW_MESSAGE, role }, window.location.origin);
    }, 200);
    return () => window.clearTimeout(t);
  }, [role, ready]);

  // 右の欄の高さに合わせて、枠の大きさを変える
  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      const h = el.clientHeight - 12;
      const w = el.clientWidth - 24;
      setScale(Math.max(0.55, Math.min(0.9, h / (FRAME_H + 24), w / (FRAME_W + 24))));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <aside className="flex w-[380px] shrink-0 flex-col border-l border-[#e8e6e0] bg-[linear-gradient(180deg,#fbfaf6,#f4f2ea)] min-[900px]:min-h-0">
      <div className="shrink-0 px-4 pb-2 pt-3">
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-1.5 text-[12.5px] font-bold text-[#163828]">
            <Smartphone className="h-4 w-4 text-[#b0913f]" aria-hidden />
            公開したときの見た目
          </p>
          {progress ? (
            <span className="text-[11.5px] font-bold tabular-nums text-[#6b776f]">
              入力 {progress.filled}/{progress.total}
            </span>
          ) : null}
        </div>
        {progress ? (
          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-[#e9e5d9]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#2f7d4e] to-[#c9a54e] transition-all duration-500"
              style={{ width: `${Math.round((progress.filled / Math.max(progress.total, 1)) * 100)}%` }}
            />
          </div>
        ) : null}
        <p className="mt-1.5 text-[11px] text-[#8a968c]">入力するとすぐ変わります。中はスクロールできます。</p>
      </div>
      <div ref={boxRef} className="relative min-h-0 flex-1 overflow-hidden px-1 pb-3">
        <div
          className="absolute left-1/2 top-0 origin-top"
          style={{ width: FRAME_W + 24, height: FRAME_H + 24, transform: `translateX(-50%) scale(${scale})` }}
        >
          <div className="h-full w-full rounded-[44px] bg-[#1c2420] p-3 shadow-[0_24px_50px_rgba(14,42,29,0.28)]">
            <div className="relative h-full w-full overflow-hidden rounded-[34px] bg-white">
              <iframe
                ref={ref}
                title="公開したときの見た目"
                src="/listing-preview/recruitment"
                className="h-full w-full border-0"
                style={{ width: FRAME_W, height: FRAME_H }}
              />
              {!ready ? (
                <div className="absolute inset-0 flex items-center justify-center bg-white text-[12px] text-[#8a968c]">読みこみ中…</div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
