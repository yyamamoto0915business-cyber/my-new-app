import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * お店のページに埋めこむ、お店自身のインスタの投稿。
 * 写真はコピーせず、インスタ公式の埋めこみで投稿そのものを出す（components/stores/detail/StoreInstagramPosts.tsx）。
 */

export const MAX_INSTAGRAM_POSTS = 6;

/** 投稿のリンクを https://www.instagram.com/p/コード/ の形にそろえる。投稿でなければ null */
export function normalizeInstagramPostUrl(input: string): string | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || !/^(www\.)?instagram\.com$/.test(url.hostname)) return null;
  // /p/コード/ ・ /reel/コード/ ・ /アカウント名/p/コード/ の形
  const m = url.pathname.match(/^\/(?:[A-Za-z0-9._]{1,30}\/)?(p|reel|reels|tv)\/([A-Za-z0-9_-]{5,40})\/?$/);
  if (!m) return null;
  const kind = m[1] === "p" || m[1] === "tv" ? "p" : "reel";
  return `https://www.instagram.com/${kind}/${m[2]}/`;
}

export async function loadStoreInstagramPosts(admin: SupabaseClient | null, storeId: string): Promise<string[]> {
  if (!admin) return [];
  const { data } = await admin.from("store_instagram_posts").select("urls").eq("store_id", storeId).maybeSingle();
  const urls = (data?.urls as string[] | undefined) ?? [];
  return urls.map(normalizeInstagramPostUrl).filter((u): u is string => !!u).slice(0, MAX_INSTAGRAM_POSTS);
}
