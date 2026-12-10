import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/api-auth";
import { listVisibleReposts } from "@/lib/db/community-post-reposts";
import { listLikedPostIds } from "@/lib/db/community-post-likes";
import { isProfilePrivate } from "@/lib/db/account-privacy";
import { isBlockedBetween } from "@/lib/db/moderation";
import { getFollowByPair } from "@/lib/db/user-follows";
import { applyLikedByMe, mapDbCommunityPostToView } from "@/lib/posts/map-community-post";

type Params = { params: Promise<{ id: string }> };

/** ほかの人がリポストした投稿。アルバムと同じく、非公開アカウントはフォローを承認された人だけ */
export async function GET(_request: Request, { params }: Params) {
  const { id: ownerId } = await params;
  const viewer = await getApiUser();
  const isSelf = viewer?.id === ownerId;
  const blocked = !isSelf && (await isBlockedBetween(viewer?.id ?? null, ownerId));
  const follow = viewer && !isSelf ? await getFollowByPair(viewer.id, ownerId) : null;
  const locked =
    blocked || (!isSelf && follow?.status !== "accepted" && (await isProfilePrivate(ownerId)));
  if (locked) return NextResponse.json({ locked: true, posts: [] });

  const rows = await listVisibleReposts(ownerId, viewer?.id ?? null);
  const liked = viewer
    ? await listLikedPostIds(viewer.id, rows.map((r) => r.id))
    : new Set<string>();
  const posts = applyLikedByMe(rows.map((row) => ({ ...mapDbCommunityPostToView(row), createdAt: row.created_at })), liked);
  return NextResponse.json(
    { locked: false, posts },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
