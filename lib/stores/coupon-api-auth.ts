import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireOrganizerApi } from "@/lib/organizer/require-organizer-api";
import { createAdminClient } from "@/lib/supabase/admin";
import { getOrganizerIdByStoreId } from "@/lib/db/stores";
import { getStoreCoupon, type StoreCoupon } from "@/lib/stores/coupons";
import type { OrganizerRole } from "@/lib/organizer/team";

/** お店のクーポンの API：ログイン・役割・「自分の（チームの）お店か」を確かめる */
export async function requireStoreCouponApi(
  storeId: string,
  minRole: OrganizerRole,
): Promise<{ ok: true; admin: SupabaseClient } | { ok: false; response: NextResponse }> {
  const auth = await requireOrganizerApi(minRole);
  if (!auth.ok) return auth;
  const admin = createAdminClient();
  if (!admin) return { ok: false, response: NextResponse.json({ error: "データベースに接続できません" }, { status: 503 }) };
  const owner = await getOrganizerIdByStoreId(admin, storeId).catch(() => null);
  if (!owner || owner !== auth.organizerId) {
    return { ok: false, response: NextResponse.json({ error: "お店が見つかりません" }, { status: 404 }) };
  }
  return { ok: true, admin };
}

/** そのお店のクーポンか */
export async function loadOwnCoupon(
  admin: SupabaseClient,
  storeId: string,
  couponId: string,
): Promise<StoreCoupon | null> {
  const c = await getStoreCoupon(admin, couponId);
  return c && c.storeId === storeId ? c : null;
}

export const TABLE_NOT_READY = "クーポンの準備ができていません（運営にお知らせください）";
