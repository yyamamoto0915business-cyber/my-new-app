"use client";

import Image from "next/image";
import Link from "next/link";
import {
  Search,
  Check,
  CalendarDays,
  Store,
  HandHeart,
  Truck,
  LayoutGrid,
  Gamepad2,
} from "lucide-react";
import {
  DiscoverHeroCatchphrase,
  SearchLeafIcon,
} from "@/components/home/DiscoverHeroCatchphrase";

const HERO_IMAGE = "/machi/hero-town-info.png";

type ChipDef = {
  key: string;
  label: string;
  Icon: React.ElementType | null;
};

/** まちの情報：横断種別 */
export const TOWN_INFO_KIND_CHIPS: ChipDef[] = [
  { key: "all", label: "すべて", Icon: LayoutGrid },
  { key: "event", label: "イベント", Icon: CalendarDays },
  { key: "store", label: "お店・教室", Icon: Store },
  { key: "volunteer", label: "ボランティア", Icon: HandHeart },
  { key: "kitchen", label: "キッチンカー", Icon: Truck },
  { key: "game", label: "ゲーム", Icon: Gamepad2 },
];

const ABOUT_POINTS = [
  "イベント・店舗・募集・ゲームをまとめて探せます",
  "主催者と直接つながれます",
  "参加・お手伝いの記録が残ります",
];

type Props = {
  searchQuery: string;
  onSearchQueryChange: (v: string) => void;
  activeChip: string;
  onChipClick: (key: string) => void;
};

export function PcDiscoverHero({
  searchQuery,
  onSearchQueryChange,
  activeChip,
  onChipClick,
}: Props) {
  return (
    <section
      className="relative overflow-hidden rounded-[16px] shadow-[0_2px_12px_rgba(15,23,42,0.06)]"
      aria-label="まちの情報を探す"
    >
      <Image
        src={HERO_IMAGE}
        alt=""
        fill
        priority
        className="object-cover object-[72%_center]"
        sizes="(min-width: 900px) 1280px, 100vw"
      />
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#eef4ee]/94 via-[#eef4ee]/62 to-transparent"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute inset-y-0 left-0 w-[48%] bg-gradient-to-r from-[#eef4ee]/96 to-transparent"
        aria-hidden
      />

      <div className="relative grid grid-cols-[minmax(0,1fr)_minmax(220px,260px)] items-center gap-4 px-5 py-3 lg:gap-6 lg:px-6 lg:py-3.5">
        <div className="flex min-w-0 flex-col gap-2.5">
          <DiscoverHeroCatchphrase size="pc" className="max-w-full" />

          <div className="w-full max-w-[34rem]">
            <div className="flex h-10 items-center gap-2 rounded-full border border-[#cfe0d4] bg-white px-3.5 shadow-[0_3px_14px_rgba(22,59,46,0.08)]">
              <Search className="h-3.5 w-3.5 shrink-0 text-[#5B9E5A]" aria-hidden />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                placeholder="キーワードで探す（イベント・お店・募集など）"
                className="min-w-0 flex-1 bg-transparent text-[13px] text-[#1a2e22] placeholder:text-[#8a938c] outline-none"
              />
              <SearchLeafIcon className="h-3.5 w-3.5" />
            </div>

            <div className="mt-1.5 flex flex-nowrap gap-1.5 overflow-x-auto scrollbar-hide">
              {TOWN_INFO_KIND_CHIPS.map(({ key, label, Icon }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => onChipClick(key)}
                  className={`inline-flex h-7 shrink-0 items-center gap-1 rounded-full border px-2.5 text-[11px] font-medium shadow-sm transition ${
                    activeChip === key
                      ? "border-[#2D7A4F]/60 bg-[#2D7A4F] text-white"
                      : "border-white/85 bg-white/92 text-[#3d5c48] hover:bg-white"
                  }`}
                >
                  {Icon && <Icon className="h-3 w-3" aria-hidden />}
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <aside className="self-center">
          <div className="w-full rounded-[12px] border border-white/80 bg-white/95 px-4 py-3.5 shadow-[0_8px_28px_rgba(15,23,42,0.09)] backdrop-blur-[2px]">
            <h2
              className="text-[13px] font-semibold text-[#0e1610]"
              style={{
                fontFamily:
                  "var(--font-shippori-mincho), 'Shippori Mincho', 'Noto Serif JP', serif",
              }}
            >
              MachiGlyphとは
            </h2>
            <p className="mt-1 text-[10px] leading-relaxed text-[#5a6a60]">
              まちの情報を、ひとつの場所で見つけられます。
            </p>
            <ul className="mt-2 space-y-1.5">
              {ABOUT_POINTS.map((point) => (
                <li
                  key={point}
                  className="flex items-start gap-1.5 text-[10px] leading-snug text-[#3d5c48]"
                >
                  <Check className="mt-0.5 h-3 w-3 shrink-0 text-[#4a9a68]" aria-hidden />
                  {point}
                </li>
              ))}
            </ul>
            <Link
              href="/guide"
              className="mt-2.5 inline-flex h-8 w-full items-center justify-center gap-1 rounded-[9px] bg-[#1a2b3c] text-[11px] font-medium text-white transition hover:opacity-90"
            >
              詳しく見る
              <span aria-hidden>→</span>
            </Link>
          </div>
        </aside>
      </div>
    </section>
  );
}
