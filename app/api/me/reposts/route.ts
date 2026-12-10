import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/api-auth";
import { listVisibleReposts } from "@/lib/db/community-post-reposts";
import { listLikedPostIds } from "@/lib/db/community-post-likes";
import { applyLikedByMe, mapDbCommunityPostToView } from "@/lib/posts/map-community-post";

/** 自分がリポストした投稿（マイページの「リポスト」タブ） */
export async function GET() {
  const user = await getApiUser();
  if (!user) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const rows = await listVisibleReposts(user.id, user.id);
  const liked = await listLikedPostIds(user.id, rows.map((r) => r.id));
  const posts = applyLikedByMe(rows.map((row) => ({ ...mapDbCommunityPostToView(row), createdAt: row.created_at })), liked).map((p) => ({
    ...p,
    repostedByMe: true,
  }));
  return NextResponse.json({ posts }, { headers: { "Cache-Control": "private, no-store" } });
}
