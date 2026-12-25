import { NextRequest, NextResponse } from "next/server";
import { requireDeveloperAdminWithSupabase } from "@/lib/auth/admin";
import { createRouteSupabaseClient } from "@/lib/supabase/route";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPhotoImageUrl, getPlacePhotos, placesEnabled, searchPlaces } from "@/lib/google/places";
import { readStoreGooglePhotoSetting } from "@/lib/stores/google-photos";

/**
 * お店のページに出す Google マップの写真を、運営が選ぶ（管理画面の「代わりに掲載」）。
 * GET ?stores=名前 … お店を探す
 * GET ?q=名前 住所 … Google マップで場所を探す
 * GET ?storeId=…[&placeId=…] … 今の設定と、写真の候補（その場で取る。保存しない）
 * POST { storeId, placeId, picks, clearCover } … 保存（picks が空なら設定を消す）
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PLACE = /^[A-Za-z0-9_-]{10,300}$/;
const KEY = /^[0-9a-f]{20}$/;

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
  const sp = req.nextUrl.searchParams;

  const storeQuery = sp.get("stores");
  if (storeQuery !== null) {
    const q = storeQuery.trim().slice(0, 60).replace(/[%_,()]/g, "");
    if (!q) return NextResponse.json({ stores: [] });
    const { data } = await g.admin
      .from("stores")
      .select("id, name, address, status")
      .ilike("name", `%${q}%`)
      .order("updated_at", { ascending: false })
      .limit(12);
    return NextResponse.json({ stores: data ?? [] });
  }

  const q = sp.get("q");
  if (q !== null) {
    const r = await searchPlaces(q);
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
    return NextResponse.json({ places: r.places });
  }

  const storeId = sp.get("storeId") ?? "";
  if (!UUID.test(storeId)) return NextResponse.json({ error: "お店を選んでください" }, { status: 400 });
  const [{ data: store }, setting] = await Promise.all([
    g.admin.from("stores").select("id, name, address, cover_image_url, gallery_images").eq("id", storeId).maybeSingle(),
    readStoreGooglePhotoSetting(g.admin, storeId),
  ]);
  if (!store) return NextResponse.json({ error: "お店が見つかりません" }, { status: 404 });
  const placeId = sp.get("placeId") || setting?.placeId || null;
  let candidates: { key: string; src: string; author: string; authorUrl: string | null; width: number; height: number }[] = [];
  let mapsUrl: string | null = null;
  if (placeId && PLACE.test(placeId) && placesEnabled()) {
    const place = await getPlacePhotos(placeId);
    if (!place) return NextResponse.json({ error: "Google から写真を取れませんでした" }, { status: 502 });
    mapsUrl = place.mapsUrl;
    const urls = await Promise.all(place.photos.map((p) => getPhotoImageUrl(p.name, 480).catch(() => null)));
    candidates = place.photos.flatMap((p, i) =>
      urls[i] ? [{ key: p.key, src: urls[i]!, author: p.author, authorUrl: p.authorUrl, width: p.width, height: p.height }] : [],
    );
  }
  return NextResponse.json({
    enabled: placesEnabled(),
    store,
    placeId,
    picks: setting?.placeId === placeId ? setting.picks : [],
    mapsUrl,
    candidates,
  });
}

export async function POST(req: NextRequest) {
  const g = await guard(req);
  if ("error" in g) return g.error;
  const body = (await req.json().catch(() => null)) as { storeId?: unknown; placeId?: unknown; picks?: unknown; clearCover?: unknown } | null;
  const storeId = typeof body?.storeId === "string" ? body.storeId : "";
  if (!UUID.test(storeId)) return NextResponse.json({ error: "お店を選んでください" }, { status: 400 });
  const picks = Array.isArray(body?.picks) ? [...new Set(body.picks.filter((k): k is string => typeof k === "string" && KEY.test(k)))] : [];
  if (picks.length > 10) return NextResponse.json({ error: "写真は10枚までです" }, { status: 400 });
  const placeId = typeof body?.placeId === "string" ? body.placeId : "";

  if (picks.length === 0) {
    const { error } = await g.admin.from("store_google_photos").delete().eq("store_id", storeId);
    if (error) return NextResponse.json({ error: "保存できませんでした" }, { status: 500 });
  } else {
    if (!PLACE.test(placeId)) return NextResponse.json({ error: "Google マップの場所を選んでください" }, { status: 400 });
    const { error } = await g.admin
      .from("store_google_photos")
      .upsert({ store_id: storeId, place_id: placeId, picks, updated_by: g.profileId, updated_at: new Date().toISOString() });
    if (error) return NextResponse.json({ error: "保存できませんでした" }, { status: 500 });
  }
  // 文字だけの表紙を外して、Google の1枚目を表紙にする
  // 写真の一覧に同じ画像が入っていれば、そちらも外す（文字の表紙が2枚目に残らないように）
  if (body?.clearCover === true) {
    const { data: cur } = await g.admin.from("stores").select("cover_image_url, gallery_images").eq("id", storeId).maybeSingle();
    const row = cur as { cover_image_url: string | null; gallery_images: string[] | null } | null;
    const gallery = (row?.gallery_images ?? []).filter((u) => u !== row?.cover_image_url);
    const { error } = await g.admin.from("stores").update({ cover_image_url: null, gallery_images: gallery }).eq("id", storeId);
    if (error) return NextResponse.json({ error: "表紙を外せませんでした" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
