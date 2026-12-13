import { Ticket } from "lucide-react";

/** お店のカードにつける「クーポンあり」の小さな印 */
export function CouponBadge() {
  return (
    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-[#e2cf9f] bg-[#fbf4e2] px-1.5 py-0.5 text-[10px] font-bold text-[#8a6a1f]">
      <Ticket className="h-3 w-3" aria-hidden />
      クーポンあり
    </span>
  );
}
