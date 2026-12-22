/**
 * 楽天トラベルの宿をキーワードで探す（楽天ウェブサービス・サーバーからだけ呼ぶ）。
 *
 * 2026 年に API が新しいドメイン（openapi.rakuten.co.jp）とキーの組（アプリ ID ＋ Access Key）に変わった。
 * 版の日付が変わることがあるので、呼ぶ先は RAKUTEN_TRAVEL_KEYWORD_URL で差し替えられる。
 * 予約リンクは、アフィリエイトのリンクでなければ楽天アフィリエイトの形（hb.afl.rakuten.co.jp）で包む。
 */

const DEFAULT_KEYWORD_URL = "https://openapi.rakuten.co.jp/engine/api/Travel/KeywordHotelSearch/20260731";
/** 楽天ウェブサービスの「許可するサイト」に入れたサイト（Referer / Origin で送る） */
const SITE_ORIGIN = "https://machiglyph.jp";

export type RakutenHotel = {
  hotelNo: string;
  name: string;
  /** 楽天トラベルの宿のページ（アフィリエイトのリンク） */
  bookingUrl: string;
  special: string | null;
  address: string | null;
  postalCode: string | null;
  phone: string | null;
  access: string | null;
  imageUrl: string | null;
  roomImageUrl: string | null;
  minCharge: number | null;
  reviewAverage: number | null;
  reviewCount: number | null;
};

export type RakutenSearchResult =
  | { ok: true; hotels: RakutenHotel[]; page: number; pageCount: number; total: number }
  | { ok: false; error: string };

export function rakutenTravelConfigured(): boolean {
  return !!(process.env.RAKUTEN_APP_ID && process.env.RAKUTEN_ACCESS_KEY && process.env.RAKUTEN_AFFILIATE_ID);
}

/** 楽天のリンクをアフィリエイトのリンクにする（すでにそうならそのまま） */
export function toRakutenAffiliateUrl(url: string, affiliateId: string): string {
  try {
    if (new URL(url).hostname === "hb.afl.rakuten.co.jp") return url;
  } catch {
    return url;
  }
  return `https://hb.afl.rakuten.co.jp/hgc/${affiliateId}/?pc=${encodeURIComponent(url)}&m=${encodeURIComponent(url)}`;
}

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}
function num(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

/** hotels の1件から hotelBasicInfo を取り出す（formatVersion 1 と 2 のどちらの形でも） */
function basicInfoOf(entry: unknown): Record<string, unknown> | null {
  const parts: unknown[] = Array.isArray(entry)
    ? entry
    : entry && typeof entry === "object" && Array.isArray((entry as { hotel?: unknown }).hotel)
      ? ((entry as { hotel: unknown[] }).hotel)
      : [entry];
  for (const p of parts) {
    if (p && typeof p === "object" && "hotelBasicInfo" in p) {
      return (p as { hotelBasicInfo: Record<string, unknown> }).hotelBasicInfo;
    }
  }
  return null;
}

export async function searchRakutenHotels(keyword: string, page = 1): Promise<RakutenSearchResult> {
  const appId = process.env.RAKUTEN_APP_ID;
  const accessKey = process.env.RAKUTEN_ACCESS_KEY;
  const affiliateId = process.env.RAKUTEN_AFFILIATE_ID;
  if (!appId || !accessKey || !affiliateId) {
    return { ok: false, error: "楽天の ID がまだ設定されていません（RAKUTEN_APP_ID / RAKUTEN_ACCESS_KEY / RAKUTEN_AFFILIATE_ID）" };
  }
  const q = keyword.trim();
  if (q.length < 2) return { ok: false, error: "地域名などを2文字以上で入れてください" };

  const url = new URL(process.env.RAKUTEN_TRAVEL_KEYWORD_URL || DEFAULT_KEYWORD_URL);
  url.searchParams.set("applicationId", appId);
  url.searchParams.set("accessKey", accessKey);
  url.searchParams.set("affiliateId", affiliateId);
  url.searchParams.set("format", "json");
  url.searchParams.set("formatVersion", "2");
  url.searchParams.set("keyword", q);
  url.searchParams.set("hits", "30");
  url.searchParams.set("page", String(Math.max(1, Math.min(100, Math.floor(page)))));

  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Referer: `${SITE_ORIGIN}/`, Origin: SITE_ORIGIN },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    return { ok: false, error: "楽天につながりませんでした" };
  }
  const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (res.status === 404 || (json && json.error === "not_found")) {
    return { ok: true, hotels: [], page: 1, pageCount: 0, total: 0 };
  }
  if (!res.ok || !json) {
    const detail = json ? str(json.error_description) ?? str(json.error) ?? "" : "";
    return { ok: false, error: `楽天の検索に失敗しました（${res.status}${detail ? `：${detail}` : ""}）` };
  }

  const paging = (json.pagingInfo ?? {}) as Record<string, unknown>;
  const hotels: RakutenHotel[] = [];
  for (const entry of (json.hotels as unknown[]) ?? []) {
    const b = basicInfoOf(entry);
    if (!b) continue;
    const hotelNo = b.hotelNo != null ? String(b.hotelNo) : null;
    const name = str(b.hotelName);
    const info = str(b.hotelInformationUrl) ?? str(b.planListUrl);
    if (!hotelNo || !name || !info) continue;
    hotels.push({
      hotelNo,
      name,
      bookingUrl: toRakutenAffiliateUrl(info, affiliateId),
      special: str(b.hotelSpecial),
      address: [str(b.address1), str(b.address2)].filter(Boolean).join("") || null,
      postalCode: str(b.postalCode),
      phone: str(b.telephoneNo),
      access: str(b.access),
      imageUrl: str(b.hotelImageUrl),
      roomImageUrl: str(b.roomImageUrl),
      minCharge: num(b.hotelMinCharge),
      reviewAverage: num(b.reviewAverage),
      reviewCount: num(b.reviewCount),
    });
  }
  return {
    ok: true,
    hotels,
    page: num(paging.page) ?? 1,
    pageCount: num(paging.pageCount) ?? 1,
    total: num(paging.recordCount) ?? hotels.length,
  };
}
