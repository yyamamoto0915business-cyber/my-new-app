import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOrganizerApi } from "@/lib/organizer/require-organizer-api";
import { listOrganizerCommunityPosts } from "@/lib/db/community-posts";
import { countAcceptedFollowers } from "@/lib/db/user-follows";

export type OrganizerMypageResponse = {
  organizerId: string;
  bio: string | null;
  area: string | null;
  followers: number;
  posts: {
    id: string;
    imageUrl: string;
    isVideo: boolean;
    photoCount: number;
    likeCount: number;
  }[];
};

/** GET：主催者マイページの上（自己紹介・フォロワー数）と、団体として出した投稿の一覧 */
export async function GET() {
  const ctx = await requireOrganizerApi("staff");
  if (!ctx.ok) return ctx.response;
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "データベースに接続できません" }, { status: 503 });

  const [{ data: org }, { data: op }, rows] = await Promise.all([
    admin.from("organizers").select("profile_id").eq("id", ctx.organizerId).maybeSingle(),
    admin.from("organizer_profiles").select("short_bio, bio, activity_area").eq("organizer_id", ctx.organizerId).maybeSingle(),
    listOrganizerCommunityPosts(ctx.organizerId, { includeAll: true, limit: 90 }),
  ]);
  const followers = org?.profile_id ? await countAcceptedFollowers(org.profile_id as string) : 0;

  const posts = rows.map((r) => {
    const isVideo = r.media_type === "video";
    return {
      id: r.id,
      imageUrl: (isVideo ? r.poster_url ?? r.media_url : r.media_url) ?? "",
      isVideo,
      photoCount: isVideo ? 0 : 1 + (r.gallery_images ?? []).filter((u) => u && u !== r.media_url).length,
      likeCount: r.like_count ?? 0,
    };
  });

  const body: OrganizerMypageResponse = {
    organizerId: ctx.organizerId,
    bio: ((op?.short_bio as string | null) || (op?.bio as string | null)) ?? null,
    area: (op?.activity_area as string | null) ?? null,
    followers,
    posts,
  };
  return NextResponse.json(body);
}
