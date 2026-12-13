import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { listFeaturedCoupons } from "@/lib/stores/coupons";

/** GET: ホームの「クーポンがあるお店」。だれでも見られる（公開中のお店の公開中のクーポンだけ） */
export async function GET() {
  const admin = createAdminClient();
  if (!admin) return NextResponse.json([]);
  const list = await listFeaturedCoupons(admin, 10);
  return NextResponse.json(list, { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } });
}
