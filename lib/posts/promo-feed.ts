import type { CommunityPost } from "@/lib/posts/mock-feed";

/**
 * みんなの投稿の一覧で、運営が代わりに掲載したお店の投稿（isPromo）をどう並べるか。
 * - 1つの主催者からは1件だけ（同じような投稿がずらっと並ばないように）。
 *   どれを残すかは、代わりに掲載の投稿の中で題名がほかと重なりにくいもの（例：「〇〇校の教室のようす」）を選ぶ。
 * - 利用者の投稿を先に出し、代わりに掲載の投稿は利用者の投稿 3 件ごとに 1 件はさむ。
 *   利用者の投稿がなくなったら、残りをそのまま続ける。
 * 外した投稿は消さない（お店・主催者のページには今まで通り出る）。
 */

const REGULAR_PER_PROMO = 3;

export function pickOnePromoPerOrganizer(posts: CommunityPost[]): CommunityPost[] {
  const titleCount = new Map<string, number>();
  for (const p of posts) {
    if (!p.isPromo) continue;
    const t = p.title.trim();
    titleCount.set(t, (titleCount.get(t) ?? 0) + 1);
  }
  // 主催者ごとに、題名の重なりが一番少ない投稿（同じなら前＝新しいほう）を選ぶ
  const chosen = new Map<string, CommunityPost>();
  for (const p of posts) {
    if (!p.isPromo) continue;
    const key = p.organizerId || p.authorId || p.id;
    const prev = chosen.get(key);
    const score = titleCount.get(p.title.trim()) ?? 0;
    if (!prev || score < (titleCount.get(prev.title.trim()) ?? 0)) chosen.set(key, p);
  }
  const keep = new Set([...chosen.values()].map((p) => p.id));
  return posts.filter((p) => !p.isPromo || keep.has(p.id));
}

export function interleavePromos(posts: CommunityPost[]): CommunityPost[] {
  const regular = posts.filter((p) => !p.isPromo);
  const promos = posts.filter((p) => p.isPromo);
  if (promos.length === 0 || regular.length === 0) return posts;
  const out: CommunityPost[] = [];
  let r = 0;
  let q = 0;
  while (r < regular.length || q < promos.length) {
    for (let i = 0; i < REGULAR_PER_PROMO && r < regular.length; i++) out.push(regular[r++]);
    if (q < promos.length) out.push(promos[q++]);
  }
  return out;
}

/** 一覧用にまとめて整える（1主催者1件 → 利用者の投稿の間にはさむ） */
export function arrangeFeedWithPromos(posts: CommunityPost[]): CommunityPost[] {
  return interleavePromos(pickOnePromoPerOrganizer(posts));
}
