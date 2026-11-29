import { NextRequest, NextResponse } from "next/server";
import { loadOwnCoupon, requireStoreCouponApi } from "@/lib/stores/coupon-api-auth";
import { listCouponClaims, markClaimUsedByStaff } from "@/lib/stores/coupons";

type Params = { params: Promise<{ id: string; couponId: string }> };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** GET：受け取った人の一覧 */
export async function GET(_req: NextRequest, { params }: Params) {
  const { id, couponId } = await params;
  const auth = await requireStoreCouponApi(id, "staff");
  if (!auth.ok) return auth.response;
  const coupon = await loadOwnCoupon(auth.admin, id, couponId);
  if (!coupon) return NextResponse.json({ error: "クーポンが見つかりません" }, { status: 404 });
  try {
    return NextResponse.json({ claims: await listCouponClaims(auth.admin, couponId) });
  } catch (e) {
    console.error("store coupon claims GET:", e);
    return NextResponse.json({ error: "読み込めませんでした" }, { status: 500 });
  }
}

/** POST：お店が使用済みにする（スタッフもできる） */
export async function POST(req: NextRequest, { params }: Params) {
  const { id, couponId } = await params;
  const auth = await requireStoreCouponApi(id, "staff");
  if (!auth.ok) return auth.response;
  const coupon = await loadOwnCoupon(auth.admin, id, couponId);
  if (!coupon) return NextResponse.json({ error: "クーポンが見つかりません" }, { status: 404 });
  const body = (await req.json().catch(() => ({}))) as { claimId?: unknown };
  const claimId = typeof body.claimId === "string" ? body.claimId : "";
  if (!UUID_RE.test(claimId)) return NextResponse.json({ error: "見つかりません" }, { status: 400 });
  try {
    const claim = await markClaimUsedByStaff(auth.admin, couponId, claimId);
    if (!claim) return NextResponse.json({ error: "もう使用済みです" }, { status: 409 });
    return NextResponse.json({ claim });
  } catch (e) {
    console.error("store coupon claims POST:", e);
    return NextResponse.json({ error: "使用済みにできませんでした" }, { status: 500 });
  }
}
