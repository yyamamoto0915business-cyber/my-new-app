import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  getCommunityPostAccess,
  getCommunityPostsByIds,
} from "@/lib/db/community-posts";
import { isProfilePrivate, listPrivateProfileIds } from "@/lib/db/account-privacy";
import { listHiddenUserIds } from "@/lib/db/moderation";
import { createNotification } from "@/lib/db/notifications";
import type { DbCommunityPost } from "@/lib/db/community-posts-types";

/**
 * 投稿のリポスト（2026-12-10〜）。他の人の公開の投稿を、自分のマイページにも載せる。
 * 表は community_post_reposts（00146）。見る・足す・消すは自分の分だけ（RLS）。
 * 他の人のリポストの一覧はサーバーが読み、公開の決まりを確かめてから返す。
 */

function isUuid(value: string | null | undefined): value is string {
  return Boolean(
    value &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value),
  );
}

export async function isRepostedByMe(userId: string, postId: string): Promise<boolean> {
  if (!isUuid(userId) || !isUuid(postId)) return false;
  const supabase = await createClient();
  if (!supabase) return false;
  const { data, error } = await supabase
    .from("community_post_reposts")
    .select("post_id")
    .eq("user_id", userId)
    .eq("post_id", postId)
    .maybeSingle();
  if (error) {
    console.error("isRepostedByMe:", error.message);
    return false;
  }
  return Boolean(data);
}

export async function setCommunityPostRepost(
  postId: string,
  userId: string,
  userName: string,
  on: boolean,
): Promise<{ reposted: boolean } | { error: string; status: number }> {
  if (!isUuid(postId) || !isUuid(userId)) {
    return { error: "投稿が見つかりません", status: 404 };
  }
  const supabase = await createClient();
  const writer = createAdminClient() ?? supabase;
  if (!supabase || !writer) return { error: "いまは使えません", status: 503 };

  if (!on) {
    const { error } = await writer
      .from("community_post_reposts")
      .delete()
      .eq("post_id", postId)
      .eq("user_id", userId);
    if (error) {
      console.error("setCommunityPostRepost delete:", error.message);
      return { error: "取り消せませんでした", status: 500 };
    }
    return { reposted: false };
  }

  // 見られる投稿だけ（下書き・ブロックしあっている人のものは見つからない扱い）
  const access = await getCommunityPostAccess(postId, userId);
  if (access.kind !== "ok") return { error: "投稿が見つかりません", status: 404 };
  const post = access.post;
  if (post.author_id === userId) {
    return { error: "自分の投稿はリポストできません", status: 400 };
  }
  // 非公開にした投稿・非公開アカウントの人の投稿は、ほかの人のページに広げない
  if (post.status !== "public" || (await isProfilePrivate(post.author_id))) {
    return { error: "この投稿はリポストできません", status: 403 };
  }

  const { error } = await writer
    .from("community_post_reposts")
    .insert({ post_id: postId, user_id: userId });
  const duplicate =
    error && (error.code === "23505" || /duplicate|unique/i.test(error.message));
  if (error && !duplicate) {
    console.error("setCommunityPostRepost insert:", error.message);
    return { error: "リポストできませんでした", status: 500 };
  }

  if (!error && post.author_id) {
    const shortTitle = post.title.length > 32 ? `${post.title.slice(0, 32)}…` : post.title;
    await createNotification(
      supabase,
      post.author_id,
      "other",
      `${userName}さんが「${shortTitle}」をリポストしました`,
      {
        body: "あなたの投稿が、その人のマイページで紹介されています。",
        link: `/posts/${postId}`,
      },
    );
  }
  return { reposted: true };
}

/**
 * ownerId がリポストした投稿のうち、viewerId に見せてよいもの（新しい順）。
 * owner のアカウントが非公開かどうかは、呼ぶ側（API）で先に確かめる。
 */
export async function listVisibleReposts(
  ownerId: string,
  viewerId: string | null,
  limit = 60,
): Promise<DbCommunityPost[]> {
  if (!isUuid(ownerId)) return [];
  const reader = createAdminClient() ?? (await createClient());
  if (!reader) return [];
  const { data, error } = await reader
    .from("community_post_reposts")
    .select("post_id")
    .eq("user_id", ownerId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) {
    console.error("listVisibleReposts:", error.message);
    return [];
  }
  const ids = (data ?? []).map((r) => r.post_id as string);
  if (ids.length === 0) return [];

  const posts = await getCommunityPostsByIds(ids);
  const byId = new Map(posts.map((p) => [p.id, p]));
  const authorIds = posts.map((p) => p.author_id).filter((id): id is string => Boolean(id));
  const [privateIds, hiddenForViewer, hiddenForOwner] = await Promise.all([
    listPrivateProfileIds(authorIds),
    listHiddenUserIds(viewerId),
    listHiddenUserIds(ownerId),
  ]);

  const out: DbCommunityPost[] = [];
  for (const id of ids) {
    const post = byId.get(id);
    if (!post || post.status !== "public") continue;
    const author = post.author_id;
    if (author && author !== viewerId) {
      if (privateIds.has(author)) continue;
      if (hiddenForViewer.has(author)) continue;
    }
    if (author && hiddenForOwner.has(author)) continue;
    out.push(post);
  }
  return out;
}
