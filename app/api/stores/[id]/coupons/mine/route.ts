import { NextRequest, NextResponse } from "next/server";
import { requirePublicCoupon } from "@/lib/stores/coupon-public-api";
import { listMyStoreClaims } from "@/lib/stores/coupons";

type Params = { params: Promise<{ id: string }> };

/** GET：このお店で、自分が受け取ったクーポン */
export async function GET(_req: NextRequest, { params }: Params) {
  const { id } = await params;
  const auth = await requirePublicCoupon(id, null);
  if (!auth.ok) return auth.response;
  try {
    return NextResponse.json({ claims: await listMyStoreClaims(auth.admin, id, auth.user.id) });
  } catch (e) {
    console.error("my store coupons GET:", e);
    return NextResponse.json({ error: "読み込めませんでした" }, { status: 500 });
  }
}
