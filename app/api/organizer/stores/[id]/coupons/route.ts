import { NextRequest, NextResponse } from "next/server";
import { requireStoreCouponApi, TABLE_NOT_READY } from "@/lib/stores/coupon-api-auth";
import { createStoreCoupon, listStoreCouponsWithStats, parseCouponInput } from "@/lib/stores/coupons";

type Params = { params: Promise<{ id: string }> };

/** GET：このお店のクーポン（受け取り・使用の数つき） */
export async function GET(_req: NextRequest, { params }: Params) {
  const { id } = await params;
  const auth = await requireStoreCouponApi(id, "staff");
  if (!auth.ok) return auth.response;
  try {
    const coupons = await listStoreCouponsWithStats(auth.admin, id);
    if (coupons === null) return NextResponse.json({ coupons: [], ready: false });
    return NextResponse.json({ coupons, ready: true });
  } catch (e) {
    console.error("store coupons GET:", e);
    return NextResponse.json({ error: "クーポンを読み込めませんでした" }, { status: 500 });
  }
}

/** POST：クーポンを作る */
export async function POST(req: NextRequest, { params }: Params) {
  const { id } = await params;
  const auth = await requireStoreCouponApi(id, "editor");
  if (!auth.ok) return auth.response;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  const input = parseCouponInput(body, false);
  if (typeof input === "string") return NextResponse.json({ error: input }, { status: 400 });
  try {
    const coupon = await createStoreCoupon(auth.admin, id, input);
    return NextResponse.json({ coupon: { ...coupon, claimed: 0, used: 0 } });
  } catch (e) {
    console.error("store coupons POST:", e);
    const msg = (e as Error).message;
    return NextResponse.json({ error: /store_coupons/.test(msg) ? TABLE_NOT_READY : "クーポンを作れませんでした" }, { status: 500 });
  }
}
