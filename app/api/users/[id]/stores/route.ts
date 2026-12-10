import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/api-auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { isBlockedBetween } from "@/lib/db/moderation";

type Params = { params: Promise<{ id: string }> };

export type ProfileStore = {
  id: string;
  kind: "store" | "kitchen_car";
  name: string;
  category: string | null;
  tagline: string | null;
  coverImageUrl: string | null;
  galleryImages: string[];
};

/**
 * その人（主催者のアカウント）が出している公開中のお店・キッチンカー。
 * プロフィールにお店を出す・投稿がまだないときにお店の写真で埋めるために使う。お店のページは誰でも見られるので、ブロックだけ見る
 */
export async function GET(_request: Request, { params }: Params) {
  const { id: ownerId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(ownerId)) return NextResponse.json({ stores: [] });
  const viewer = await getApiUser();
  if (viewer?.id !== ownerId && (await isBlockedBetween(viewer?.id ?? null, ownerId))) {
    return NextResponse.json({ stores: [] });
  }
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ stores: [] });

  const { data: orgs } = await admin.from("organizers").select("id").eq("profile_id", ownerId);
  const orgIds = (orgs ?? []).map((o) => o.id as string);
  if (orgIds.length === 0) return NextResponse.json({ stores: [] });

  const { data } = await admin
    .from("stores")
    .select("id, kind, name, category, tagline, cover_image_url, gallery_images")
    .in("organizer_id", orgIds)
    .eq("status", "public")
    .order("published_at", { ascending: false })
    .limit(6);

  const stores: ProfileStore[] = (data ?? []).map((r) => ({
    id: r.id as string,
    kind: r.kind === "kitchen_car" ? "kitchen_car" : "store",
    name: (r.name as string) ?? "",
    category: (r.category as string | null) ?? null,
    tagline: (r.tagline as string | null) ?? null,
    coverImageUrl: (r.cover_image_url as string | null) ?? null,
    galleryImages: Array.isArray(r.gallery_images) ? (r.gallery_images as string[]).filter(Boolean) : [],
  }));
  return NextResponse.json({ stores }, { headers: { "Cache-Control": "private, max-age=60" } });
}
