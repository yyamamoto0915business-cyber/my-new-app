import { createHash } from "node:crypto";

/**
 * Google Places API (New) の小さな窓口。キーはサーバーだけで使う（GOOGLE_PLACES_API_KEY）。
 * 決まり（https://developers.google.com/maps/documentation/places/web-service/policies）：
 * - 写真の名前（photo name）は保存しない・期限がある → 毎回取り直す
 * - 出すところには「Google Maps」と撮った人の名前・リンクを出す
 * - 保存してよいのは place_id だけ
 */

const BASE = "https://places.googleapis.com/v1";

export type PlaceCandidate = { id: string; name: string; address: string };

export type PlacePhoto = {
  /** 選んだ写真を見分ける印（保存してよい：Google の値そのものではなくハッシュ） */
  key: string;
  /** 写真の名前（保存しない。その場で画像の URL を取るためだけに使う） */
  name: string;
  width: number;
  height: number;
  author: string;
  authorUrl: string | null;
  /** その写真を Google マップで開くリンク（出典として出す。決まりで元の写真を見られるようにする） */
  photoUrl: string | null;
};

export type PlacePhotos = { mapsUrl: string | null; photos: PlacePhoto[] };

function apiKey(): string | null {
  return process.env.GOOGLE_PLACES_API_KEY?.trim() || null;
}

/** 場所を Google マップで開くリンク（place_id から作る。API で取らないので無料） */
export function placeMapsUrl(placeId: string): string {
  return `https://www.google.com/maps/place/?q=place_id:${encodeURIComponent(placeId)}`;
}

export function placesEnabled(): boolean {
  return apiKey() !== null;
}

type RawPhoto = {
  name?: string;
  widthPx?: number;
  heightPx?: number;
  authorAttributions?: { displayName?: string; uri?: string }[];
  googleMapsUri?: string;
};

/**
 * 選んだ写真を見分ける印。写真の名前は変わる・保存できないので、写真のリンク（googleMapsUri）に入っている
 * 写真の番号からハッシュを作る。番号がないときだけ、撮った人と大きさを使う。
 */
export function photoKey(p: { photoUrl: string | null; authorUrl: string | null; author: string; width: number; height: number }): string {
  const mediaId = p.photoUrl?.match(/!1s([A-Za-z0-9_-]{10,})/)?.[1];
  const basis = mediaId ? `m:${mediaId}` : `${p.authorUrl ?? p.author}|${p.width}x${p.height}`;
  return createHash("sha256").update(basis).digest("hex").slice(0, 20);
}

/** 名前と住所で場所を探す（管理画面用） */
export async function searchPlaces(query: string): Promise<{ ok: true; places: PlaceCandidate[] } | { ok: false; error: string }> {
  const key = apiKey();
  if (!key) return { ok: false, error: "Google のキー（GOOGLE_PLACES_API_KEY）がまだ入っていません" };
  const q = query.trim().slice(0, 200);
  if (!q) return { ok: false, error: "お店の名前を入れてください" };
  const res = await fetch(`${BASE}/places:searchText`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": key,
      "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress",
    },
    body: JSON.stringify({ textQuery: q, languageCode: "ja", regionCode: "JP", pageSize: 8 }),
    cache: "no-store",
  }).catch(() => null);
  if (!res?.ok) return { ok: false, error: `Google で探せませんでした（${res?.status ?? "通信エラー"}）` };
  const json = (await res.json().catch(() => null)) as { places?: { id?: string; displayName?: { text?: string }; formattedAddress?: string }[] } | null;
  const places = (json?.places ?? [])
    .filter((p) => p.id)
    .map((p) => ({ id: p.id!, name: p.displayName?.text ?? "", address: (p.formattedAddress ?? "").replace(/^日本、\s*/, "") }));
  return { ok: true, places };
}

/** その場所の写真の一覧（撮った人つき）。写真の名前は呼ぶたびに新しく取る */
export async function getPlacePhotos(placeId: string): Promise<PlacePhotos | null> {
  const key = apiKey();
  if (!key || !/^[A-Za-z0-9_-]{10,300}$/.test(placeId)) return null;
  const res = await fetch(`${BASE}/places/${encodeURIComponent(placeId)}?languageCode=ja`, {
    // photos だけなら「IDs Only」の区分で回数の上限なく無料。googleMapsUri を足すと有料の区分になるので、リンクは ID から作る
    headers: { "X-Goog-Api-Key": key, "X-Goog-FieldMask": "photos" },
    cache: "no-store",
  }).catch(() => null);
  if (!res?.ok) return null;
  const json = (await res.json().catch(() => null)) as { photos?: RawPhoto[] } | null;
  const photos: PlacePhoto[] = [];
  for (const p of json?.photos ?? []) {
    if (!p.name) continue;
    const a = p.authorAttributions?.[0];
    const base = {
      author: a?.displayName?.trim() || "Google マップのユーザー",
      authorUrl: a?.uri ?? null,
      photoUrl: p.googleMapsUri && /^https:\/\//.test(p.googleMapsUri) ? p.googleMapsUri : null,
      width: p.widthPx ?? 0,
      height: p.heightPx ?? 0,
    };
    photos.push({ ...base, name: p.name, key: photoKey(base) });
  }
  return { mapsUrl: placeMapsUrl(placeId), photos };
}

/** 写真の名前から、画面に出す画像の URL を取る（キーを含まない URL が返る。保存しない） */
export async function getPhotoImageUrl(photoName: string, maxWidth: number): Promise<string | null> {
  const key = apiKey();
  if (!key || !/^places\/[^/]+\/photos\/[^/]+$/.test(photoName)) return null;
  const w = Math.max(100, Math.min(4800, Math.round(maxWidth)));
  const res = await fetch(`${BASE}/${photoName}/media?maxWidthPx=${w}&skipHttpRedirect=true`, {
    headers: { "X-Goog-Api-Key": key },
    cache: "no-store",
  }).catch(() => null);
  if (!res?.ok) return null;
  const json = (await res.json().catch(() => null)) as { photoUri?: string } | null;
  return json?.photoUri && /^https:\/\//.test(json.photoUri) ? json.photoUri : null;
}
