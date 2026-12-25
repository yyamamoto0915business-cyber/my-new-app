import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchStoreById } from "@/lib/db/stores";
import { normalizeLinkUrl, DEFAULT_BOOKING_LABEL } from "@/lib/stores/types";
import { shouldShowEditorialPr } from "@/lib/stores/editorial-pr";
import { withPartnerCovers } from "@/lib/stores/partner-photos";

/**
 * イベントのページに出す「ひもづいたお店」のカード用の中身。
 * 予約はお店のページの予約ボタン（代わりに掲載ならアフィリエイトのリンク）からにするので、
 * イベント側には予約リンクを持たせず、ここでお店の予約リンクを読んで出す。
 */
export type EventLinkedStore = {
  id: string;
  name: string;
  category: string | null;
  address: string | null;
  coverImageUrl: string | null;
  bookingUrl: string | null;
  bookingLabel: string;
  /** お店のページへのリンク（下書きのお店は主催者のプレビューへ） */
  href: string;
  /** 代わりに掲載＋アフィリエイトの予約リンク（お店のページと同じ判定） */
  editorialPr: boolean;
  /** 予約ボタンの押された数を数えるか（下書きのお店のプレビューでは数えない） */
  trackClicks: boolean;
};

export async function getEventLinkedStore(storeId: string | null | undefined): Promise<EventLinkedStore | null> {
  const id = storeId?.trim();
  if (!id) return null;
  const supabase = await createClient();
  if (!supabase) return null;
  try {
    // 見えるかどうかは RLS に任せる（公開中のお店はだれでも・下書きは主催者のメンバーだけ）
    const store = await fetchStoreById(supabase, id);
    if (!store) return null;
    const isPublic = store.status === "public";
    const admin = createAdminClient();
    const [[withCover], editorialPr] = await Promise.all([
      withPartnerCovers(admin, [store]).catch(() => [store]),
      shouldShowEditorialPr(admin, store).catch(() => false),
    ]);
    return {
      id: store.id,
      name: store.name,
      category: store.category?.trim() || null,
      address: store.address?.trim() || null,
      coverImageUrl: withCover.coverImageUrl?.trim() || null,
      bookingUrl: normalizeLinkUrl(store.bookingUrl),
      bookingLabel: store.bookingLabel?.trim() || DEFAULT_BOOKING_LABEL,
      href: store.kind === "kitchen_car" ? `/kitchen-cars/${store.id}` : isPublic ? `/stores/${store.id}` : `/stores/${store.id}/preview`,
      editorialPr,
      trackClicks: isPublic,
    };
  } catch (e) {
    console.error("getEventLinkedStore:", e);
    return null;
  }
}
