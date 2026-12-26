"use client";

import { useMemo } from "react";
import Link from "next/link";
import { CalendarDays, MapPin } from "lucide-react";
import type { Event } from "@/lib/db/types";
import { getEventStatus } from "@/lib/events";
import { getJstTodayYmd } from "@/lib/jst-date";
import { EventThumbnail } from "@/components/event-thumbnail";
import { MobileSectionHeading } from "@/components/home/mobile/MobileSectionHeading";
import { COUPON_TONES, CouponCard, todayJst } from "@/components/home/mobile/MobileCouponStores";
import type { FeaturedCoupon } from "@/lib/stores/coupon-shared";

const WEEKDAY_JA = ["日", "月", "火", "水", "木", "金", "土"] as const;
function formatDate(ymd: string): string {
  const [, m, d] = ymd.split("-").map(Number);
  if (!m || !d) return ymd;
  const wd = new Date(`${ymd}T12:00:00+09:00`).getUTCDay();
  return `${m}/${d}(${WEEKDAY_JA[wd]})`;
}

/** まちの情報（PC）の右の欄：選んだ地域の近日のイベントと、クーポンがあるお店 */
export function PcAreaSidebar({ events, loading, coupons }: { events: Event[]; loading: boolean; coupons: FeaturedCoupon[] }) {
  const upcoming = useMemo(() => {
    const today = getJstTodayYmd();
    return events
      .filter((e) => getEventStatus(e) !== "ended")
      .sort(
        (a, b) =>
          (a.date < today ? today : a.date).localeCompare(b.date < today ? today : b.date) ||
          (a.startTime || "").localeCompare(b.startTime || ""),
      )
      .slice(0, 5);
  }, [events]);
  const today = todayJst();

  return (
    <div className="space-y-6">
      {loading ? (
        <div className="h-[260px] animate-pulse rounded-[16px] bg-[#e5ede6]" />
      ) : upcoming.length > 0 ? (
        <section aria-label="近日開催のイベント">
          <MobileSectionHeading icon="📅" title="近日開催のイベント" href="/events" />
          <ul className="space-y-1">
            {upcoming.map((e) => (
              <li key={e.id}>
                <Link href={`/events/${e.id}`} className="flex gap-3 rounded-[12px] p-1.5 hover:bg-[#f1f5f1]">
                  <span className="relative h-[60px] w-[60px] shrink-0 overflow-hidden rounded-[10px] bg-[#e8ede4]">
                    <EventThumbnail imageUrl={e.imageUrl} alt="" rounded="none" fill />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-[13px] font-bold leading-snug text-[#163828] [overflow-wrap:anywhere]">{e.title}</span>
                    <span className="mt-0.5 flex items-center gap-2 text-[11.5px] text-[#4f5d54]">
                      <span className="flex items-center gap-0.5">
                        <CalendarDays className="h-3 w-3" aria-hidden />
                        {formatDate(e.date)}
                      </span>
                      <span className="flex min-w-0 items-center gap-0.5">
                        <MapPin className="h-3 w-3 shrink-0" aria-hidden />
                        <span className="truncate">{e.location || e.prefecture || "場所未定"}</span>
                      </span>
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {coupons.length > 0 ? (
        <section aria-label="クーポンがあるお店">
          <MobileSectionHeading icon="🎟️" title="クーポンがあるお店" />
          <div className="space-y-2.5">
            {coupons.slice(0, 3).map((c, i) => (
              <CouponCard key={c.id} c={c} tone={COUPON_TONES[i % COUPON_TONES.length]} today={today} fill notchCls="bg-[#fbfcf9]" />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
