import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getApiUser, type ApiUser } from "@/lib/api-auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStoreCoupon, type StoreCoupon } from "@/lib/stores/coupons";

/** お客さん側：ログインと、公開中のお店のクーポンかを確かめる */
export async function requirePublicCoupon(
  storeId: string,
  couponId: string | null,
): Promise<
  | { ok: true; admin: SupabaseClient; user: ApiUser; coupon: StoreCoupon | null }
  | { ok: false; response: NextResponse }
> {
  const user = await getApiUser();
  if (!user) return { ok: false, response: NextResponse.json({ error: "ログインが必要です" }, { status: 401 }) };
  const admin = createAdminClient();
  if (!admin) return { ok: false, response: NextResponse.json({ error: "データベースに接続できません" }, { status: 503 }) };
  const { data: store } = await admin.from("stores").select("id, status").eq("id", storeId).maybeSingle();
  if (!store || (store as { status: string }).status !== "public") {
    return { ok: false, response: NextResponse.json({ error: "このお店はまだ公開されていません" }, { status: 404 }) };
  }
  if (!couponId) return { ok: true, admin, user, coupon: null };
  const coupon = await getStoreCoupon(admin, couponId).catch(() => null);
  if (!coupon || coupon.storeId !== storeId) {
    return { ok: false, response: NextResponse.json({ error: "このクーポンは見つかりません" }, { status: 404 }) };
  }
  return { ok: true, admin, user, coupon };
}
