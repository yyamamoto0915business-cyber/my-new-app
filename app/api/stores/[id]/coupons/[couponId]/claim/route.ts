import { NextRequest, NextResponse } from "next/server";
import { requirePublicCoupon } from "@/lib/stores/coupon-public-api";
import { claimStoreCoupon } from "@/lib/stores/coupons";

type Params = { params: Promise<{ id: string; couponId: string }> };

/** POST：クーポンを受け取る（1人1枚） */
export async function POST(_req: NextRequest, { params }: Params) {
  const { id, couponId } = await params;
  const auth = await requirePublicCoupon(id, couponId);
  if (!auth.ok) return auth.response;
  const { data: profile } = await auth.admin.from("profiles").select("display_name").eq("id", auth.user.id).maybeSingle();
  const nickname = ((profile as { display_name?: string | null } | null)?.display_name || auth.user.name || "お客さま").trim();
  try {
    const result = await claimStoreCoupon(auth.admin, auth.coupon!, auth.user.id, nickname);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ claim: result.claim });
  } catch (e) {
    console.error("store coupon claim:", e);
    return NextResponse.json({ error: "受け取れませんでした" }, { status: 500 });
  }
}
