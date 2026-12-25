import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeLinkUrl, type StoreRecord } from "@/lib/stores/types";
import type { StoreGooglePhoto } from "@/lib/stores/google-photos";

/**
 * 提携先（アフィリエイト）が使ってよいとしている写真（store_partner_photos）。
 * じゃらん 遊び・体験予約の MyLink：画像の使用可・保存先は広告主側。写真は保存せず、じゃらんの画像サーバーから直接出す。
 * 出すときは「写真：じゃらん 遊び・体験予約」を添え、押すとアフィリエイトのリンク（お店の予約リンク）でプランへ進む。
 */

const JALAN_IMAGE = /^https:\/\/cdn\.activityboard\.jp\/[A-Za-z0-9]{1,40}\/pictures\/[A-Za-z0-9]{1,40}\/[A-Za-z0-9]{1,40}\.jpg$/;

export async function loadStorePartnerPhotos(admin: SupabaseClient | null, store: Pick<StoreRecord, "id" | "bookingUrl">): Promise<StoreGooglePhoto[]> {
  if (!admin) return [];
  const { data } = await admin.from("store_partner_photos").select("source, urls").eq("store_id", store.id).maybeSingle();
  const row = data as { source: string; urls: string[] | null } | null;
  if (!row || row.source !== "jalan") return [];
  const link = normalizeLinkUrl(store.bookingUrl);
  return (row.urls ?? [])
    .filter((u) => JALAN_IMAGE.test(u))
    .slice(0, 10)
    .map((src) => ({ src, credit: { author: "じゃらん 遊び・体験予約", authorUrl: link, sourceUrl: null, sourceLabel: null } }));
}
