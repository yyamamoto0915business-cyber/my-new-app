import type { SupabaseClient } from "@supabase/supabase-js";
import type { StoreRecord } from "@/lib/stores/types";
import type { StorePhotoCredit } from "@/components/stores/detail/StoreHomepage";
import { getPhotoImageUrl, getPlacePhotos, placesEnabled } from "@/lib/google/places";

/**
 * お店のページに出す Google マップの写真（運営が管理画面で選んだもの）。
 * 写真は保存できないので、ページを開くたびに Google から取ってくる。
 * 出すときは必ず出典（StorePhotoCredit）を添える。
 */

export type StoreGooglePhoto = { src: string; credit: StorePhotoCredit };

export type StoreGooglePhotoSetting = { placeId: string; picks: string[] };

export async function readStoreGooglePhotoSetting(admin: SupabaseClient, storeId: string): Promise<StoreGooglePhotoSetting | null> {
  const { data } = await admin.from("store_google_photos").select("place_id, picks").eq("store_id", storeId).maybeSingle();
  const row = data as { place_id: string; picks: string[] | null } | null;
  if (!row?.place_id) return null;
  return { placeId: row.place_id, picks: row.picks ?? [] };
}

/** 選んだ写真を、出す順番で取ってくる。キーがない・Google が答えないときは空（ページはそのまま出る） */
export async function loadStoreGooglePhotos(admin: SupabaseClient | null, storeId: string): Promise<StoreGooglePhoto[]> {
  if (!admin || !placesEnabled()) return [];
  const setting = await readStoreGooglePhotoSetting(admin, storeId).catch(() => null);
  if (!setting || setting.picks.length === 0) return [];
  const place = await getPlacePhotos(setting.placeId);
  if (!place) return [];
  const byKey = new Map(place.photos.map((p) => [p.key, p]));
  // Google から消えた写真は飛ばす
  const chosen = setting.picks.map((k) => byKey.get(k)).filter((p): p is NonNullable<typeof p> => Boolean(p));
  const urls = await Promise.all(chosen.map((p) => getPhotoImageUrl(p.name, 1600).catch(() => null)));
  const out: StoreGooglePhoto[] = [];
  chosen.forEach((p, i) => {
    const src = urls[i];
    if (src) out.push({ src, credit: { author: p.author, authorUrl: p.authorUrl, sourceUrl: place.mapsUrl } });
  });
  return out;
}

/**
 * お店の写真に Google の写真を足す。お店の写真（もらった写真）が先、Google の写真はそのあと。
 * お店の写真がなければ、Google の1枚目が表紙になる。
 */
export function withGooglePhotos(store: StoreRecord, photos: StoreGooglePhoto[]): { store: StoreRecord; photoCredits: Record<string, StorePhotoCredit> } {
  if (photos.length === 0) return { store, photoCredits: {} };
  const photoCredits = Object.fromEntries(photos.map((p) => [p.src, p.credit]));
  const srcs = photos.map((p) => p.src);
  if (store.coverImageUrl?.trim()) {
    return { store: { ...store, galleryImages: [...store.galleryImages, ...srcs] }, photoCredits };
  }
  return { store: { ...store, coverImageUrl: srcs[0]!, galleryImages: [...srcs.slice(1), ...store.galleryImages] }, photoCredits };
}
