"use client";

import Link from "next/link";
import Image from "next/image";
import { isPartnerImageUrl } from "@/lib/images/partner-image";
import { MapPin, Store, Ticket, Truck } from "lucide-react";
import { MobileSectionHeading } from "@/components/home/mobile/MobileSectionHeading";
import type { FeaturedCoupon } from "@/lib/stores/coupon-shared";

const SERIF = "var(--font-serif-display), 'Shippori Mincho', serif";
const TONES = ["from-[#f3e7cf] to-[#e9d6ad]", "from-[#e3efe4] to-[#cfe2d2]", "from-[#f6e2da] to-[#ecc9bb]"];

function md(ymd: string): string {
  const [, m, d] = ymd.split("-").map(Number);
  return `${m}/${d}`;
}

export function todayJst(): string {
  return new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
}

function whenLabel(c: FeaturedCoupon, today: string): string | null {
  if (c.startsOn && today < c.startsOn) return `${md(c.startsOn)}から`;
  if (c.endsOn) return c.endsOn === today ? "今日まで" : `${md(c.endsOn)}まで`;
  return null;
}

export const COUPON_TONES = TONES;

/** チケットの形のクーポンカード。fill：枠いっぱいの幅（PC の並び）／ notchCls：切り欠きの色（置く場所の背景） */
export function CouponCard({
  c,
  tone,
  today,
  fill = false,
  notchCls = "bg-[#fbfcf9]",
}: {
  c: FeaturedCoupon;
  tone: string;
  today: string;
  fill?: boolean;
  notchCls?: string;
}) {
  const when = whenLabel(c, today);
  const StoreIcon = c.store.kind === "kitchen_car" ? Truck : Store;
  return (
    <Link
      href={c.store.href}
      aria-label={`${c.store.name}のクーポン「${c.title}」を見る`}
      className={`relative flex overflow-hidden ${fill ? "w-full min-w-0 hover:border-[#d9c48f]" : "w-[72%] max-w-[280px] shrink-0 snap-start"} rounded-[16px] border border-[#e8dcc0] bg-white shadow-[0_3px_10px_rgba(22,56,40,0.06)] active:bg-[#fffdf8]`}
    >
      <span className={`relative flex w-[28%] shrink-0 flex-col items-center justify-center bg-gradient-to-br ${tone}`}>
        {c.store.coverImageUrl ? (
          <>
            <Image src={c.store.coverImageUrl} alt="" fill sizes="80px" className="object-cover" unoptimized={isPartnerImageUrl(c.store.coverImageUrl)} />
            <span className="absolute inset-0 bg-[#2a2218]/25" aria-hidden />
            <Ticket className="relative h-6 w-6 text-white drop-shadow" aria-hidden />
          </>
        ) : (
          <>
            <Ticket className="h-6 w-6 text-[#8a6a1f]" aria-hidden />
            <span className="mt-1 text-[10px] font-bold text-[#8a6a1f]">COUPON</span>
          </>
        )}
      </span>
      {/* 切り取り線 */}
      <span className="relative w-0 border-l-2 border-dashed border-[#e8dcc0]" aria-hidden>
        <span className={`absolute -left-[7px] -top-[7px] h-3 w-3 rounded-full ${notchCls}`} />
        <span className={`absolute -bottom-[7px] -left-[7px] h-3 w-3 rounded-full ${notchCls}`} />
      </span>
      <span className="min-w-0 flex-1 px-3 py-2.5">
        <span className="line-clamp-2 block text-[14px] font-bold leading-snug text-[#2a2218] [overflow-wrap:anywhere]" style={{ fontFamily: SERIF }}>
          {c.title}
        </span>
        <span className="mt-1 flex items-center gap-1 text-[11px] text-[#4f5d54]">
          <StoreIcon className="h-3 w-3 shrink-0" aria-hidden />
          <span className="truncate">{c.store.name}</span>
        </span>
        <span className="mt-0.5 flex items-center justify-between gap-1 text-[11px] text-[#4f5d54]">
          <span className="flex min-w-0 items-center gap-1">
            {c.store.areaLabel ? (
              <>
                <MapPin className="h-3 w-3 shrink-0" aria-hidden />
                <span className="truncate">{c.store.areaLabel}</span>
              </>
            ) : null}
          </span>
          {when || c.remaining != null ? (
            <span className="shrink-0 font-semibold text-[#8a6a1f]">{c.remaining != null ? `のこり${c.remaining}枚` : when}</span>
          ) : null}
        </span>
      </span>
    </Link>
  );
}

/** まちの情報（スマホ）：「クーポンがあるお店」。1つもないときは出さない */
export function MobileCouponStores({ coupons }: { coupons: FeaturedCoupon[] }) {
  if (coupons.length === 0) return null;
  const today = todayJst();
  return (
    <section aria-label="クーポンがあるお店">
      <MobileSectionHeading eyebrow="COUPON" title="クーポンがあるお店" />
      <div className="-mx-3 -my-2 flex snap-x scroll-px-3 gap-2 overflow-x-auto px-3 py-2 scrollbar-hide">
        {coupons.map((c, i) => (
          <CouponCard key={c.id} c={c} tone={TONES[i % TONES.length]} today={today} />
        ))}
      </div>
    </section>
  );
}
