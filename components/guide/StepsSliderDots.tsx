"use client";

import { useEffect, useState } from "react";

/**
 * はじめかたの横スライドの下に出す点（● ○ ○ ○）。いま見ている1枚に合わせて動く。
 * 押すと、その1枚までスライドする。スマホだけ（広い画面は横に全部並ぶので出さない）。
 */
export function StepsSliderDots({ targetId, count }: { targetId: string; count: number }) {
  const [active, setActive] = useState(0);

  useEffect(() => {
    const el = document.getElementById(targetId);
    if (!el) return;
    const onScroll = () => {
      const first = el.firstElementChild as HTMLElement | null;
      if (!first) return;
      const step = first.offsetWidth + 10;
      // 最後まで行ったら最後の点に
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
      setActive(atEnd ? count - 1 : Math.min(count - 1, Math.round(el.scrollLeft / step)));
    };
    onScroll();
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [targetId, count]);

  const go = (i: number) => {
    const el = document.getElementById(targetId);
    const item = el?.children[i] as HTMLElement | undefined;
    if (el && item) el.scrollTo({ left: item.offsetLeft - el.offsetLeft - 16, behavior: "smooth" });
  };

  return (
    <div className="flex items-center gap-1.5 tablet:hidden" role="tablist" aria-label="はじめかたの何枚目か">
      {Array.from({ length: count }).map((_, i) => (
        <button
          key={i}
          type="button"
          role="tab"
          aria-selected={i === active}
          aria-label={`${i + 1}枚目`}
          onClick={() => go(i)}
          className="flex h-6 items-center justify-center px-0.5"
        >
          <span
            className={`block h-2 rounded-full transition-all ${i === active ? "w-5 bg-[#173f2c]" : "w-2 bg-[#cfc9ba]"}`}
          />
        </button>
      ))}
    </div>
  );
}
