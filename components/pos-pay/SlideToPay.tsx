"use client";

import { useRef, useState } from "react";
import { ArrowRight, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * つまみを右へスライドして確定するボタン（PayPay のような操作）。
 * 最後まで動かして指を離したときに onConfirm を呼ぶ（Apple Pay は指を離した瞬間でないと開けないので、ここで同期的に呼ぶ）。
 * キーボードでは Enter / Space で確定できる。
 */
export function SlideToPay({
  label,
  busy,
  disabled,
  onConfirm,
}: {
  label: string;
  busy?: boolean;
  disabled?: boolean;
  onConfirm: () => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const startX = useRef<number | null>(null);
  const [x, setX] = useState(0);
  const [dragging, setDragging] = useState(false);
  /** 動かせる幅（指を置いたときに測る） */
  const [span, setSpan] = useState(1);
  const KNOB = 56;
  const PAD = 6;

  const max = () => Math.max(1, (trackRef.current?.clientWidth ?? 300) - KNOB - PAD * 2);

  const onDown = (e: React.PointerEvent) => {
    if (busy || disabled) return;
    setSpan(max());
    startX.current = e.clientX - x;
    setDragging(true);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    if (startX.current === null) return;
    setX(Math.min(max(), Math.max(0, e.clientX - startX.current)));
  };
  const onUp = () => {
    if (startX.current === null) return;
    startX.current = null;
    setDragging(false);
    if (x >= max() * 0.85) {
      setX(max());
      onConfirm();
      window.setTimeout(() => setX(0), 600);
    } else {
      setX(0);
    }
  };

  const progress = Math.min(1, x / span);

  return (
    <div
      ref={trackRef}
      className={cn(
        "relative h-[68px] w-full select-none overflow-hidden rounded-full bg-[#173f2c] touch-none",
        (disabled || busy) && "opacity-70"
      )}
    >
      <span
        className="pointer-events-none absolute inset-0 flex items-center justify-center pl-12 text-[17px] font-bold tracking-[0.06em] text-[#f6ebc8]"
        style={{ opacity: 1 - progress * 0.9 }}
        aria-hidden
      >
        {busy ? "お支払いしています…" : label}
      </span>
      <button
        type="button"
        aria-label={label}
        disabled={disabled || busy}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={() => {
          startX.current = null;
          setDragging(false);
          setX(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onConfirm();
          }
        }}
        className="absolute top-[6px] flex h-14 w-14 items-center justify-center rounded-full bg-[#f6ebc8] text-[#173f2c] shadow-[0_4px_12px_rgba(0,0,0,0.18)] outline-none focus-visible:ring-4 focus-visible:ring-[#c9a54e]"
        style={{ left: PAD + x, transition: dragging ? "none" : "left 180ms ease-out" }}
      >
        {busy ? <Loader2 className="h-6 w-6 animate-spin" aria-hidden /> : <ArrowRight className="h-6 w-6" strokeWidth={2.6} aria-hidden />}
      </button>
    </div>
  );
}
