import { NextRequest, NextResponse } from "next/server";
import { requirePublicCoupon } from "@/lib/stores/coupon-public-api";
import { redeemStoreCouponBySelf } from "@/lib/stores/coupons";

type Params = { params: Promise<{ id: string; couponId: string }> };

/** POST：お客さんが自分で使う（お店が「自分で使える」にしているときだけ） */
export async function POST(_req: NextRequest, { params }: Params) {
  const { id, couponId } = await params;
  const auth = await requirePublicCoupon(id, couponId);
  if (!auth.ok) return auth.response;
  try {
    const result = await redeemStoreCouponBySelf(auth.admin, auth.coupon!, auth.user.id);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ claim: result.claim });
  } catch (e) {
    console.error("store coupon use:", e);
    return NextResponse.json({ error: "使えませんでした" }, { status: 500 });
  }
}
