"use client";

import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { CATEGORY_ART } from "@/components/home/category-art";

/**
 * まちの情報：種類への入口（イベント・キッチンカー・お店・募集・ゲーム）。
 * アーチの窓に挿絵（お店紹介テンプレートと同じアーチ）、金の英字・明朝の名前・件数。
 * 選んでいるものは深い緑に金の縁。色は深い緑・金・生成り・テラコッタ・セージにそろえる。
 */
type KindCard = {
  key: string;
  label: string;
  en: string;
  /** 窓の中の淡い空の色（上・下） */
  sky: [string, string];
  /** PC のタイルに出すひとこと（何が見つかるか） */
  desc: string;
};

const CARDS: KindCard[] = [
  { key: "event", label: "イベント", en: "Events", sky: ["#fbe9d6", "#f7ddc4"], desc: "催し・お祭り" },
  { key: "kitchen", label: "キッチンカー", en: "Kitchen cars", sky: ["#e3eef4", "#d6e6ef"], desc: "今日の出店" },
  { key: "store", label: "お店・教室", en: "Shops", sky: ["#e6f0e2", "#d9e8d4"], desc: "カフェ・雑貨・教室" },
  { key: "volunteer", label: "募集", en: "Recruit", sky: ["#f6e3e3", "#efd6d4"], desc: "スタッフ・出店者" },
  { key: "game", label: "ゲーム", en: "Games", sky: ["#ebe6f2", "#e0d9ec"], desc: "まちをめぐる" },
];

type Props = {
  activeChip: string;
  onChipClick: (key: string) => void;
  /** 種類ごとの件数（読みこみ中は出さない） */
  counts?: Partial<Record<string, number>>;
};

const SERIF = "var(--font-serif-display), 'Shippori Mincho', serif";

function KindTile({
  card,
  active,
  count,
  onClick,
  size,
}: {
  card: KindCard;
  active: boolean;
  count?: number;
  onClick: () => void;
  size: "sm" | "lg";
}) {
  // PC：前の大きさ（高さ70px ほどの横長）に戻し、左に小さなアーチの窓の挿絵、右に英字・名前・件数
  if (size === "lg") {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        className={cn(
          "flex items-center gap-3 rounded-[16px] border p-2 pr-3 text-left transition hover:-translate-y-0.5 active:scale-[0.98]",
          active
            ? "border-[#c9a54e] bg-[linear-gradient(170deg,#24553c_0%,#173f2c_100%)] shadow-[0_10px_22px_-12px_rgba(23,63,44,0.6)]"
            : "border-[#e7dcc0] bg-[radial-gradient(120%_80%_at_20%_0%,#fffefa_0,#fbf7ec_60%,#f6f0e1_100%)] shadow-[0_1px_0_#fff_inset,0_8px_18px_-12px_rgba(23,63,44,0.35)]",
        )}
      >
        <span
          className="relative block h-[56px] w-[60px] shrink-0 overflow-hidden rounded-t-[999px] rounded-b-[10px]"
          style={{
            background: `linear-gradient(180deg, ${card.sky[0]} 0%, ${card.sky[1]} 100%)`,
            boxShadow: active ? "inset 0 0 0 1px rgba(233,212,149,.8)" : "inset 0 0 0 1px rgba(201,165,78,.55)",
          }}
          aria-hidden
        >
          <span className="absolute inset-[3px] rounded-t-[999px] rounded-b-[8px] border border-white/75" />
          <span className="absolute bottom-[2px] left-1/2 z-[1] -translate-x-1/2 origin-bottom scale-[0.62]">
            {CATEGORY_ART[card.key]}
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={cn("block whitespace-nowrap text-[8.5px] font-semibold uppercase tracking-[0.2em]", active ? "text-[#e3c97f]" : "text-[#b0913f]")}
            style={{ fontFamily: "'Cormorant Garamond', serif" }}
          >
            {card.en}
          </span>
          <span
            className={cn("block truncate text-[16px] font-semibold leading-tight", active ? "text-[#e9d495]" : "text-[#8a6a1f]")}
            style={{ fontFamily: SERIF }}
          >
            {card.label}
          </span>
          <span className={cn("mt-0.5 block truncate text-[11px]", active ? "text-[#cdbd8e]" : "text-[#8a7a55]")}>{card.desc}</span>
        </span>
        {/* 件数は右に小さな札で（1件以上のとき）。ないときは矢印だけ */}
        {count != null && count > 0 ? (
          <span
            className={cn(
              "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums",
              active ? "bg-[#f6ebc8] text-[#173f2c]" : "bg-[#173f2c] text-[#f6ebc8]",
            )}
          >
            {count}件
          </span>
        ) : (
          <ChevronRight className={cn("h-4 w-4 shrink-0", active ? "text-[#cdbd8e]" : "text-[#c4b48a]")} aria-hidden />
        )}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "relative flex shrink-0 snap-start flex-col items-center rounded-[20px] border text-center transition active:scale-[0.98]",
        size === "sm" ? "w-[100px] p-1.5 pb-2 tablet:w-auto" : "w-auto p-2 pb-3 hover:-translate-y-0.5",
        active
          ? "border-[#c9a54e] bg-[linear-gradient(170deg,#24553c_0%,#173f2c_100%)] shadow-[0_10px_22px_-12px_rgba(23,63,44,0.6)]"
          : "border-[#e7dcc0] bg-[radial-gradient(120%_80%_at_20%_0%,#fffefa_0,#fbf7ec_60%,#f6f0e1_100%)] shadow-[0_1px_0_#fff_inset,0_10px_22px_-12px_rgba(23,63,44,0.35)]",
      )}
    >
      <span
        className={cn(
          "relative mx-auto block w-full overflow-hidden rounded-t-[999px] rounded-b-[12px]",
          size === "sm" ? "h-[62px]" : "h-[112px] max-w-[150px]",
        )}
        style={{
          background: `linear-gradient(180deg, ${card.sky[0]} 0%, ${card.sky[1]} 100%)`,
          boxShadow: active ? "inset 0 0 0 1px rgba(233,212,149,.8)" : "inset 0 0 0 1px rgba(201,165,78,.55)",
        }}
        aria-hidden
      >
        <span className="absolute inset-[4px] rounded-t-[999px] rounded-b-[9px] border border-white/75" />
        <span className="absolute inset-x-0 bottom-0 h-[16px] bg-gradient-to-b from-transparent to-[rgba(246,239,220,0.9)]" />
        <span
          className={cn(
            "absolute bottom-[3px] left-1/2 z-[1] -translate-x-1/2 origin-bottom",
            "scale-[0.8]",
          )}
        >
          {CATEGORY_ART[card.key]}
        </span>
      </span>
      <span
        className={cn(
          "whitespace-nowrap text-[8.5px] font-semibold uppercase",
          size === "sm" ? "hidden" : "block",
          size === "sm" ? "mt-1.5" : "mt-2",
          size === "sm" ? "tracking-[0.14em]" : "tracking-[0.24em]",
          active ? "text-[#e3c97f]" : "text-[#b0913f]",
        )}
        style={{ fontFamily: "'Cormorant Garamond', serif" }}
      >
        {card.en}
      </span>
      <span
        className={cn(
          "block whitespace-nowrap font-semibold leading-tight",
          size === "sm" ? "mt-1.5" : "mt-0.5",
          size === "sm" ? "text-[14px]" : "text-[16px]",
          active ? "text-[#e9d495]" : "text-[#8a6a1f]",
        )}
        style={{ fontFamily: SERIF }}
      >
        {card.label}
      </span>
      {count != null && count > 0 && size === "sm" ? (
        <span
          className={cn(
            "absolute right-1 top-1 z-[2] flex h-[20px] min-w-[20px] items-center justify-center rounded-full px-1 text-[11px] font-bold tabular-nums shadow-[0_1px_3px_rgba(23,63,44,0.2)]",
            active ? "bg-[#f6ebc8] text-[#173f2c]" : "bg-[#173f2c] text-[#f6ebc8]",
          )}
          aria-label={`${count}件`}
        >
          {count}
        </span>
      ) : null}
    </button>
  );
}

/** PC：5つを横に並べる */
export function PcTownKindCards({ activeChip, onChipClick, counts }: Props) {
  return (
    <section aria-label="種類から探す" className="grid grid-cols-5 gap-3">
      {CARDS.map((card) => (
        <KindTile
          key={card.key}
          card={card}
          active={activeChip === card.key}
          count={counts?.[card.key]}
          onClick={() => onChipClick(card.key)}
          size="lg"
        />
      ))}
    </section>
  );
}

/**
 * モバイル：5つあるので横にスクロールさせ、右に続きがあると分かるよう3枚半ほど見せる
 * （タブレットでは5つを並べる）。
 */
export function MobileTownKindCards({ activeChip, onChipClick, counts }: Props) {
  return (
    <section
      aria-label="種類から探す"
      className="-mx-3 -mt-2 mb-1 flex snap-x scroll-px-3 gap-2.5 overflow-x-auto px-3 pb-3 pt-2 scrollbar-hide tablet:mx-0 tablet:grid tablet:grid-cols-5 tablet:gap-3 tablet:overflow-visible tablet:px-0"
    >
      {CARDS.map((card) => (
        <KindTile
          key={card.key}
          card={card}
          active={activeChip === card.key}
          count={counts?.[card.key]}
          onClick={() => onChipClick(card.key)}
          size="sm"
        />
      ))}
    </section>
  );
}
