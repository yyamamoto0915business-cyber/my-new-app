"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { isPartnerImageUrl } from "@/lib/images/partner-image";
import { ChevronRight, MapPin } from "lucide-react";
import { MobileSectionHeading } from "@/components/home/mobile/MobileSectionHeading";
import type { Event } from "@/lib/db/types";
import type { StoreRecord } from "@/lib/stores/types";
import type { VolunteerRoleWithEvent } from "@/lib/volunteer-utils";
import type { PublicOrganizerGame } from "@/lib/organizer/public-games";
import { buildNewArrivals, listedLabel } from "@/lib/machi/new-arrivals";
import { CouponBadge } from "@/components/home/CouponBadge";

/** 掲載からこの日数までは NEW を付ける */
const NEW_DAYS = 14;

type Props = {
  events: Event[];
  stores: StoreRecord[];
  volunteers: VolunteerRoleWithEvent[];
  games: PublicOrganizerGame[];
  loading: boolean;
  /** クーポンがあるお店の id（お店のカードに印をつける） */
  couponStoreIds?: Set<string>;
};

/** 種類ごとの札の色（掲載管理・新しく掲載と同じ色の系統） */
const KIND_TONE: Record<string, string> = {
  event: "bg-[#fdf1e4] text-[#b0631f]",
  store: "bg-[#e6f3ea] text-[#2f7d4e]",
  kitchen_car: "bg-[#e6f1fa] text-[#2f6fae]",
  volunteer: "bg-[#fbe9f0] text-[#b0466e]",
  game: "bg-[#efecfa] text-[#5b4ba5]",
};

/**
 * まちの情報（スマホ）：「新着の掲載」。
 * お店・キッチンカー・イベント・募集・ゲームを、掲載した日の新しい順に3件。何が載ったかは札で分かる。
 */
export function MobileNewArrivals({ events, stores, volunteers, games, loading, couponStoreIds }: Props) {
  // 今の時刻は最初に一度だけ取る（描くたびに変わらないように）
  const [now] = useState(() => Date.now());
  const items = useMemo(
    () => buildNewArrivals(events, stores, volunteers, games, now, 3),
    [events, stores, volunteers, games, now],
  );

  // データがないあいだは出さない（読みこみ中も場所を取らない）
  if (loading || items.length === 0) return null;

  return (
    <section aria-label="新着の掲載">
      <MobileSectionHeading eyebrow="NEW ARRIVALS" title="新着の掲載" />
      <ul className="overflow-hidden rounded-[18px] border border-[#ebeee8] bg-white shadow-[0_3px_10px_rgba(22,56,40,0.06)]">
        {items.map((item) => {
          const isNew = now - Date.parse(item.listedAt) < NEW_DAYS * 24 * 60 * 60 * 1000;
          const hasCoupon =
            (item.kind === "store" || item.kind === "kitchen_car") &&
            Boolean(couponStoreIds?.has(item.id.slice(item.id.indexOf(":") + 1)));
          return (
            <li key={item.id} className="border-b border-[#f0f2ee] last:border-b-0">
              <Link href={item.href} className="flex items-center gap-3 px-3 py-2.5 active:bg-[#fafcf9]">
                <span className="relative h-[68px] w-[68px] shrink-0 overflow-hidden rounded-[12px] bg-[#eef3ef]">
                  {item.imageUrl ? (
                    <Image src={item.imageUrl} alt="" fill sizes="68px" className="object-cover" unoptimized={isPartnerImageUrl(item.imageUrl)} />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#eef6ef] to-[#dcebdf]" aria-hidden>
                      <Image src="/brand/leaf-mark.png" alt="" width={32} height={32} unoptimized className="h-8 w-8 object-contain opacity-80" />
                    </span>
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${KIND_TONE[item.kind] ?? "bg-[#f1efea] text-[#5f6d64]"}`}>
                      {item.kindLabel}
                    </span>
                    {isNew ? (
                      <span className="shrink-0 rounded-full bg-[#4f7d3a] px-1.5 py-0.5 text-[9.5px] font-bold tracking-wide text-white">NEW</span>
                    ) : null}
                    {hasCoupon ? <CouponBadge /> : null}
                    <span className="truncate text-[11px] text-[#8a968c]">{listedLabel(item.listedAt, now)}</span>
                  </span>
                  <span className="mt-1 line-clamp-2 text-[14px] font-bold leading-snug text-[#163828] [overflow-wrap:anywhere]">
                    {item.title}
                  </span>
                  {item.areaLabel ? (
                    <span className="mt-0.5 flex items-center gap-1 text-[11px] text-[#5f6d64]">
                      <MapPin className="h-3 w-3 shrink-0" aria-hidden />
                      <span className="truncate">{item.areaLabel}</span>
                    </span>
                  ) : null}
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#a3ada6]" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
