import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/api-auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { listMyCoupons } from "@/lib/stores/coupons";

/** GET：自分が受け取ったお店のクーポン（マイページの「クーポン」） */
export async function GET() {
  const user = await getApiUser();
  if (!user) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "データベースに接続できません" }, { status: 503 });
  try {
    const items = await listMyCoupons(admin, user.id);
    return NextResponse.json({ items }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("my store coupons:", e);
    return NextResponse.json({ error: "読み込めませんでした" }, { status: 500 });
  }
}
