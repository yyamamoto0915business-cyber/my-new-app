"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { EVENT_KINDS, type EventKindKey } from "@/lib/events/kinds";
import { ORG_SERIF } from "@/components/organizer/mobile/organizer-theme";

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
      <div className="mt-1.5 grid grid-cols-4 gap-1.5 tablet:grid-cols-7">
        {EVENT_KINDS.map((k) => {
          const on = value === k.key;
          return (
            <button
              key={k.key}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? null : k.key)}
              className={cn(
                "relative flex min-h-[68px] flex-col items-center justify-center gap-1 rounded-[16px] px-1 py-2 text-center transition duration-200 active:scale-[0.96]",
                on
                  ? "bg-gradient-to-br from-[#fffaf0] to-[#f6e9c8] shadow-[0_6px_16px_-8px_rgba(14,42,29,0.45)] ring-2 ring-inset ring-[#173f2c]"
                  : "bg-white shadow-[0_4px_12px_-8px_rgba(22,56,40,0.35)] ring-1 ring-inset ring-[#e6e1d3] hover:-translate-y-0.5",
                value && !on && "opacity-60"
              )}
            >
              {on ? (
                <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#173f2c] text-[#f6ebc8]" aria-hidden>
                  <Check className="h-2.5 w-2.5" strokeWidth={3} />
                </span>
              ) : null}
              <span className="text-[20px] leading-none" aria-hidden>
                {k.icon}
              </span>
              <span className="whitespace-nowrap text-[11.5px] font-semibold tracking-[0.02em] text-[#173f2c]" style={{ fontFamily: ORG_SERIF }}>
                {k.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
