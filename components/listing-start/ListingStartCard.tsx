"use client";

import Link from "next/link";
import { ArrowRight, Megaphone } from "lucide-react";
import { LISTING_START_HREF, useListingEntry } from "@/hooks/use-listing-entry";

const SERIF = "var(--font-serif-display), 'Shippori Mincho', serif";

/** ホームの「イベントやお店を載せたい方へ」。まだ主催者でない人（ログイン前を含む）にだけ出す */
export function ListingStartCard({ compact = false }: { compact?: boolean }) {
  const entry = useListingEntry();
  if (entry !== "guest" && entry !== "member") return null;
  return (
    <section
      aria-label="イベントやお店を載せたい方へ"
      className={`overflow-hidden rounded-[18px] border border-[#e6dcc4] bg-gradient-to-br from-[#fffaf0] to-[#f6eedb] shadow-[0_3px_10px_rgba(22,56,40,0.06)] ${compact ? "p-3.5" : "p-4"}`}
    >
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-[#b08a2e] ring-1 ring-[#eadfc2]">
          <Megaphone className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 className={`${compact ? "text-[14.5px]" : "text-[15.5px]"} font-bold text-[#2a2218]`} style={{ fontFamily: SERIF }}>
            イベントやお店を載せたい方へ
          </h2>
          <p className="mt-1 text-[12px] leading-relaxed text-[#5f5a4e]">
            まちのイベント・お店・募集を載せられます。登録は無料、スマホだけではじめられます。
          </p>
        </div>
      </div>
      <Link
        href={LISTING_START_HREF}
        className="mt-3 flex h-11 w-full items-center justify-center gap-1 rounded-full bg-[#1f5e3a] text-[14px] font-bold text-white active:bg-[#184a2e] hover:bg-[#184a2e]"
      >
        掲載をはじめる
        <ArrowRight className="h-4 w-4" aria-hidden />
      </Link>
    </section>
  );
}
