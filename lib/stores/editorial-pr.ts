import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * 運営が代わりに作ったお店のページ（まだお店が受け取っていない）で、
 * 予約リンクがアフィリエイトのリンクのときに「PR」を出すための判定。
 * 受け取られたら出さない（お店のページになるので）。
 */

/** アフィリエイトのリンクの行き先（ここに足せば PR の対象になる） */
const AFFILIATE_HOSTS = [
  "hb.afl.rakuten.co.jp", // 楽天アフィリエイト
  "af.moshimo.com", // もしもアフィリエイト
  "ck.jp.ap.valuecommerce.com", // バリューコマース（じゃらん・Yahoo!トラベル）
  "px.a8.net", // A8.net（アソビューなど）
];

export function isAffiliateUrl(url: string | null | undefined): boolean {
  if (!url?.trim()) return false;
  try {
    const host = new URL(url.trim()).hostname.toLowerCase();
    return AFFILIATE_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

/** 代わりに掲載で作られ、まだ受け取られていない主催者か（organizer_claims は service_role だけが読める） */
export async function isUnclaimedProxyOrganizer(
  admin: SupabaseClient | null,
  organizerId: string | null | undefined,
): Promise<boolean> {
  if (!admin || !organizerId) return false;
  const { data } = await admin
    .from("organizer_claims")
    .select("claimed_at")
    .eq("organizer_id", organizerId)
    .maybeSingle();
  return !!data && !(data as { claimed_at: string | null }).claimed_at;
}

/** 代わりに掲載で作られ、まだ受け取られていない主催者の id をまとめて（みんなの投稿の一覧で使う） */
export async function listUnclaimedProxyOrganizerIds(
  admin: SupabaseClient | null,
): Promise<Set<string>> {
  if (!admin) return new Set();
  const { data, error } = await admin
    .from("organizer_claims")
    .select("organizer_id")
    .is("claimed_at", null);
  if (error) {
    console.error("listUnclaimedProxyOrganizerIds:", error.message);
    return new Set();
  }
  return new Set(
    ((data ?? []) as { organizer_id: string | null }[])
      .map((r) => r.organizer_id)
      .filter((id): id is string => !!id),
  );
}

/** お店のページに PR を出すか */
export async function shouldShowEditorialPr(
  admin: SupabaseClient | null,
  store: { organizerId?: string | null; bookingUrl?: string | null },
): Promise<boolean> {
  if (!isAffiliateUrl(store.bookingUrl)) return false;
  return isUnclaimedProxyOrganizer(admin, store.organizerId);
}
