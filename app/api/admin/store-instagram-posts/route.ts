import { NextRequest, NextResponse } from "next/server";
import { requireDeveloperAdminWithSupabase } from "@/lib/auth/admin";
import { createRouteSupabaseClient } from "@/lib/supabase/route";
import { createAdminClient } from "@/lib/supabase/admin";
import { MAX_INSTAGRAM_POSTS, loadStoreInstagramPosts, normalizeInstagramPostUrl } from "@/lib/stores/instagram-posts";

/**
 * お店のページに埋めこむインスタの投稿を、運営が選ぶ（管理画面の「代わりに掲載」）。
 * GET ?storeId=… … 今の設定
 * POST { storeId, urls } … 保存（urls が空なら設定を消す）
 * お店を探すのは /api/admin/store-google-photos?stores= を使う。
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function guard(req: NextRequest) {
  const supabase = createRouteSupabaseClient(req, NextResponse.next());
  if (!supabase) return { error: NextResponse.json({ error: "データベースに接続できません" }, { status: 503 }) } as const;
  const auth = await requireDeveloperAdminWithSupabase(supabase);
  if (!auth.ok) {
    return { error: NextResponse.json({ error: auth.status === 401 ? "ログインが必要です" : "開発者権限が必要です" }, { status: auth.status }) } as const;
  }
  const admin = createAdminClient();
  if (!admin) return { error: NextResponse.json({ error: "データベースに接続できません" }, { status: 503 }) } as const;
  return { admin, profileId: auth.profile.id } as const;
}

export async function GET(req: NextRequest) {
  const g = await guard(req);
  if ("error" in g) return g.error;
  const storeId = req.nextUrl.searchParams.get("storeId") ?? "";
  if (!UUID.test(storeId)) return NextResponse.json({ error: "お店を選んでください" }, { status: 400 });
  const { data: store } = await g.admin.from("stores").select("id, name, address").eq("id", storeId).maybeSingle();
  if (!store) return NextResponse.json({ error: "お店が見つかりません" }, { status: 404 });
  const urls = await loadStoreInstagramPosts(g.admin, storeId);
  return NextResponse.json({ store, urls });
}

export async function POST(req: NextRequest) {
  const g = await guard(req);
  if ("error" in g) return g.error;
  const body = (await req.json().catch(() => null)) as { storeId?: unknown; urls?: unknown } | null;
  const storeId = typeof body?.storeId === "string" ? body.storeId : "";
  if (!UUID.test(storeId)) return NextResponse.json({ error: "お店を選んでください" }, { status: 400 });
  if (!Array.isArray(body?.urls)) return NextResponse.json({ error: "投稿のリンクがありません" }, { status: 400 });

  const urls: string[] = [];
  for (const raw of body.urls) {
    if (typeof raw !== "string" || !raw.trim()) continue;
    const u = normalizeInstagramPostUrl(raw);
    if (!u) return NextResponse.json({ error: `インスタの投稿のリンクではありません：${raw.slice(0, 80)}` }, { status: 400 });
    if (!urls.includes(u)) urls.push(u);
  }
  if (urls.length > MAX_INSTAGRAM_POSTS) return NextResponse.json({ error: `投稿は${MAX_INSTAGRAM_POSTS}件までです` }, { status: 400 });

  const { data: store } = await g.admin.from("stores").select("id").eq("id", storeId).maybeSingle();
  if (!store) return NextResponse.json({ error: "お店が見つかりません" }, { status: 404 });

  if (urls.length === 0) {
    const { error } = await g.admin.from("store_instagram_posts").delete().eq("store_id", storeId);
    if (error) return NextResponse.json({ error: "保存できませんでした" }, { status: 500 });
    return NextResponse.json({ ok: true, urls });
  }
  const { error } = await g.admin
    .from("store_instagram_posts")
    .upsert({ store_id: storeId, urls, updated_by: g.profileId, updated_at: new Date().toISOString() });
  if (error) return NextResponse.json({ error: "保存できませんでした" }, { status: 500 });
  return NextResponse.json({ ok: true, urls });
}
