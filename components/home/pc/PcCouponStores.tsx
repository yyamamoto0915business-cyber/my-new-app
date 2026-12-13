"use client";

import { Ticket } from "lucide-react";
import { COUPON_TONES, CouponCard, todayJst } from "@/components/home/mobile/MobileCouponStores";
import type { FeaturedCoupon } from "@/lib/stores/coupon-shared";

/** まちの情報（PC）：「クーポンがあるお店」。1つもないときは出さない。広い画面は3枚ずつ並べ、最大6枚 */
export function PcCouponStores({ coupons }: { coupons: FeaturedCoupon[] }) {
  if (coupons.length === 0) return null;
  const today = todayJst();
  return (
    <section aria-label="クーポンがあるお店" className="space-y-2 rounded-[16px] bg-white px-3 py-3 ring-1 ring-[#e3e8e4]/80">
      <div className="flex items-center gap-1.5">
        <Ticket className="h-4 w-4 text-[#b08a2e]" aria-hidden />
        <h2 className="text-[14px] font-semibold text-[#0e1610]">クーポンがあるお店</h2>
        <span className="text-[12px] text-[#5a6a60]">お店のページで受け取って、お店で見せるだけ</span>
      </div>
      <div className="grid grid-cols-2 gap-2.5 min-[1180px]:grid-cols-3">
        {coupons.slice(0, 6).map((c, i) => (
          <CouponCard key={c.id} c={c} tone={COUPON_TONES[i % COUPON_TONES.length]} today={today} fill notchCls="bg-white" />
        ))}
      </div>
    </section>
  );
}
