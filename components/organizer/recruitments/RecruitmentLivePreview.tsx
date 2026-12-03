"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Monitor, Smartphone, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { VolunteerRoleWithEvent } from "@/lib/volunteer-utils";
import { RECRUITMENT_PREVIEW_MESSAGE } from "@/lib/recruitment-preview";

const PHONE_W = 390;
const PHONE_H = 760;
const PC_W = 1280;
const PC_H = 820;

/**
 * 作成画面（PC）の右：「利用者にはこう見えます」（お店・キッチンカーの作成画面と同じ置き方）。
 * スマホの枠で公開ページと同じ見た目を出し、「PCで見る」で大きく開く。
 * 枠の中は /listing-preview/recruitment（公開ページと同じ部品）。入力が変わるたびに送りなおす。
 */
export function RecruitmentLivePreview({
  role,
  progress,
}: {
  role: VolunteerRoleWithEvent;
  progress?: { filled: number; total: number };
}) {
  const phoneRef = useRef<HTMLIFrameElement>(null);
  const pcRef = useRef<HTMLIFrameElement>(null);
  const [phoneReady, setPhoneReady] = useState(false);
  const [pcOpen, setPcOpen] = useState(false);
  const [pcScale, setPcScale] = useState(0.7);

  const send = useCallback(
    (frame: HTMLIFrameElement | null) => {
      frame?.contentWindow?.postMessage({ type: RECRUITMENT_PREVIEW_MESSAGE, role }, window.location.origin);
    },
    [role],
  );

  // 枠のページが「読みこめた」と言ってきたら、そこへ今の内容を送る
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      if ((e.data as { type?: string } | null)?.type !== `${RECRUITMENT_PREVIEW_MESSAGE}:ready`) return;
      if (e.source === phoneRef.current?.contentWindow) {
        setPhoneReady(true);
        send(phoneRef.current);
      }
      if (e.source === pcRef.current?.contentWindow) send(pcRef.current);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [send]);

  // 入力が変わったら少し待って送る（打つたびに描き直さない）
  useEffect(() => {
    if (!phoneReady) return;
    const t = window.setTimeout(() => {
      send(phoneRef.current);
      if (pcOpen) send(pcRef.current);
    }, 200);
    return () => window.clearTimeout(t);
  }, [send, phoneReady, pcOpen]);

  // PC の見た目：画面に収まる大きさに
  useEffect(() => {
    if (!pcOpen) return;
    const fit = () => setPcScale(Math.min(1, (window.innerWidth - 96) / PC_W, (window.innerHeight - 150) / PC_H));
    fit();
    window.addEventListener("resize", fit);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPcOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("resize", fit);
      window.removeEventListener("keydown", onKey);
    };
  }, [pcOpen]);

  const scale = 0.8;

  return (
    <div className="sticky top-0 space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-[11.5px] font-bold tracking-[0.08em] text-[#b0913f]">利用者にはこう見えます</p>
        <div className="inline-flex rounded-full border border-[#e6e1d2] bg-white p-0.5" role="group" aria-label="見た目の切りかえ">
          <span className="inline-flex items-center gap-1 rounded-full bg-[#173f2c] px-2.5 py-1 text-[11.5px] font-bold text-[#f6ebc8]">
            <Smartphone className="h-3.5 w-3.5" aria-hidden />
            スマホ
          </span>
          <button
            type="button"
            onClick={() => setPcOpen(true)}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-bold text-[#3f6250] hover:text-[#173f2c]"
          >
            <Monitor className="h-3.5 w-3.5" aria-hidden />
            PCで見る
          </button>
        </div>
      </div>

      {/* スマホの枠 */}
      <div className="flex justify-center rounded-[22px] border border-[#e6e1d2] bg-[linear-gradient(180deg,#fbfaf6,#f3f0e6)] px-3 py-4">
        <div style={{ width: (PHONE_W + 20) * scale, height: (PHONE_H + 20) * scale }}>
          <div
            className="origin-top-left rounded-[42px] bg-[#1c2420] p-[10px] shadow-[0_18px_40px_rgba(14,42,29,0.25)]"
            style={{ width: PHONE_W + 20, height: PHONE_H + 20, transform: `scale(${scale})` }}
          >
            <div className="relative h-full w-full overflow-hidden rounded-[33px] bg-white">
              <iframe
                ref={phoneRef}
                title="スマホでの見た目"
                src="/listing-preview/recruitment"
                className="border-0"
                style={{ width: PHONE_W, height: PHONE_H }}
              />
              {!phoneReady ? (
                <div className="absolute inset-0 flex items-center justify-center bg-white text-[12px] text-[#8a968c]">読みこみ中…</div>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {progress ? (
        <div className="rounded-[16px] border border-[#e6e1d2] bg-white px-4 py-3">
          <div className="flex items-center justify-between text-[12px] font-bold text-[#163828]">
            入力の進み具合
            <span className="tabular-nums text-[#6b776f]">
              {progress.filled}/{progress.total}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#efece3]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#2f7d4e] to-[#c9a54e] transition-all duration-500"
              style={{ width: `${Math.round((progress.filled / Math.max(progress.total, 1)) * 100)}%` }}
            />
          </div>
          <p className="mt-1.5 text-[11px] text-[#8a968c]">入力するとすぐ変わります。枠の中はスクロールできます。</p>
        </div>
      ) : null}

      {/* PC の見た目（大きく開く） */}
      {pcOpen && typeof document !== "undefined"
        ? createPortal(
            <div
              className="fixed inset-0 z-[1000] flex flex-col items-center justify-center bg-[#0e1a14]/70 p-6 backdrop-blur-sm"
              role="dialog"
              aria-modal="true"
              aria-label="PCでの見た目"
              onClick={() => setPcOpen(false)}
            >
              <div className="mb-3 flex w-full max-w-[1280px] items-center justify-between text-white" onClick={(e) => e.stopPropagation()}>
                <p className="flex items-center gap-1.5 text-[13px] font-bold">
                  <Monitor className="h-4 w-4 text-[#e9d495]" aria-hidden />
                  PCでの見た目（公開前の見本）
                </p>
                <button
                  type="button"
                  onClick={() => setPcOpen(false)}
                  className="inline-flex h-9 items-center gap-1 rounded-full bg-white/15 px-3 text-[12.5px] font-bold hover:bg-white/25"
                >
                  <X className="h-4 w-4" aria-hidden />
                  閉じる
                </button>
              </div>
              <div
                className={cn("overflow-hidden rounded-[14px] bg-white shadow-[0_30px_80px_rgba(0,0,0,0.45)]")}
                style={{ width: PC_W * pcScale, height: PC_H * pcScale }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex h-7 items-center gap-1.5 bg-[#ece9e1] px-3" style={{ width: PC_W * pcScale }}>
                  <span className="h-2.5 w-2.5 rounded-full bg-[#e8857a]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#e9c46a]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#8cc084]" />
                </div>
                <iframe
                  ref={pcRef}
                  title="PCでの見た目"
                  src="/listing-preview/recruitment"
                  className="origin-top-left border-0"
                  style={{ width: PC_W, height: PC_H - 28 / pcScale, transform: `scale(${pcScale})` }}
                />
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
