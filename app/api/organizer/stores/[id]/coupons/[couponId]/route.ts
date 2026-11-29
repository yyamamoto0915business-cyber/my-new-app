import { NextRequest, NextResponse } from "next/server";
import { loadOwnCoupon, requireStoreCouponApi } from "@/lib/stores/coupon-api-auth";
import { deleteStoreCoupon, parseCouponInput, updateStoreCoupon } from "@/lib/stores/coupons";

type Params = { params: Promise<{ id: string; couponId: string }> };

/** PATCH：クーポンを直す・公開／非公開 */
export async function PATCH(req: NextRequest, { params }: Params) {
  const { id, couponId } = await params;
  const auth = await requireStoreCouponApi(id, "editor");
  if (!auth.ok) return auth.response;
  const current = await loadOwnCoupon(auth.admin, id, couponId);
  if (!current) return NextResponse.json({ error: "クーポンが見つかりません" }, { status: 404 });
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  const input = parseCouponInput(body, true);
  if (typeof input === "string") return NextResponse.json({ error: input }, { status: 400 });
  const startsOn = input.startsOn !== undefined ? input.startsOn : current.startsOn;
  const endsOn = input.endsOn !== undefined ? input.endsOn : current.endsOn;
  if (startsOn && endsOn && endsOn < startsOn) {
    return NextResponse.json({ error: "終わりの日は、始まりの日より後にしてください" }, { status: 400 });
  }
  try {
    const coupon = await updateStoreCoupon(auth.admin, couponId, input);
    return NextResponse.json({ coupon });
  } catch (e) {
    console.error("store coupon PATCH:", e);
    return NextResponse.json({ error: "保存できませんでした" }, { status: 500 });
  }
}

/** DELETE：クーポンを消す（受け取った人の記録も消える） */
export async function DELETE(_req: NextRequest, { params }: Params) {
  const { id, couponId } = await params;
  const auth = await requireStoreCouponApi(id, "editor");
  if (!auth.ok) return auth.response;
  const current = await loadOwnCoupon(auth.admin, id, couponId);
  if (!current) return NextResponse.json({ error: "クーポンが見つかりません" }, { status: 404 });
  try {
    await deleteStoreCoupon(auth.admin, couponId);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("store coupon DELETE:", e);
    return NextResponse.json({ error: "消せませんでした" }, { status: 500 });
  }
}
