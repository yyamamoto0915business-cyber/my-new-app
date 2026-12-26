"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { EVENT_KINDS, type EventKindKey } from "@/lib/events/kinds";

/**
 * イベントの種類（お祭り・マルシェ・フリマ…）。作る画面のいちばん上で選ぶ。
 * ホームのイベントのタブの絞りこみに使う。選ばなくても作れる（もう一度押すと外れる）。
 */
export function EventKindPicker({
  value,
  onChange,
}: {
  value: EventKindKey | null | undefined;
  onChange: (next: EventKindKey | null) => void;
}) {
  return (
    <div role="group" aria-label="イベントの種類">
      <div className="flex items-baseline justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[13px] font-semibold text-[#173f2c]">
          どんなイベントですか
          <span className="rounded-full bg-[#eef5f0] px-1.5 py-px text-[10px] font-bold text-[#4d6b5a]">おすすめ</span>
        </span>
        <span className="text-[10.5px] text-[#8a948d]">ホームで種類ごとに探せます</span>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {EVENT_KINDS.map((k) => {
          const on = value === k.key;
          return (
            <button
              key={k.key}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? null : k.key)}
              className={cn(
                "flex h-8 items-center gap-1 rounded-full px-3 text-[12.5px] font-semibold transition active:scale-[0.96]",
                on
                  ? "bg-[#173f2c] text-white shadow-[0_4px_10px_-4px_rgba(14,42,29,0.5)]"
                  : "bg-white text-[#173f2c] ring-1 ring-inset ring-[#e3ddcc] hover:ring-[#c9a24a]",
                value && !on && "opacity-60"
              )}
            >
              <span className="text-[14px] leading-none" aria-hidden>
                {k.icon}
              </span>
              <span className="whitespace-nowrap">{k.label}</span>
              {on ? <Check className="h-3 w-3 text-[#f6ebc8]" strokeWidth={3} aria-hidden /> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
