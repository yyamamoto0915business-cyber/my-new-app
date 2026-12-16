import type { SupabaseClient } from "@supabase/supabase-js";
import { PREFECTURES } from "@/lib/prefectures";
import { PUBLIC_EVENT_STATUSES } from "@/lib/public-events";

/**
 * 地域のお知らせ：ある日・ある都道府県の「出店予定」と「イベント」を集める。
 * 前日の夕方のお知らせ（/api/cron/area-digest）と、その一覧ページ（/nearby）で同じものを使う。
 */

export type AreaDigestItem = {
  kind: "schedule" | "event";
  id: string;
  /** 見出し（お店・キッチンカーの名前／イベント名） */
  title: string;
  /** 出店予定のときの出る場所（イベント名・場所） */
  place: string | null;
  startTime: string | null;
  endTime: string | null;
  imageUrl: string | null;
  href: string;
  /** キッチンカー／お店／イベント */
  label: string;
  prefecture: string;
};

/** 県名を書かないことが多い大きな市・区（政令市と東京23区） */
const CITY_TO_PREFECTURE: [string, string][] = [
  ["札幌", "北海道"], ["仙台", "宮城県"], ["さいたま", "埼玉県"], ["千葉市", "千葉県"],
  ["横浜", "神奈川県"], ["川崎", "神奈川県"], ["相模原", "神奈川県"], ["新潟", "新潟県"],
  ["静岡", "静岡県"], ["浜松", "静岡県"], ["名古屋", "愛知県"], ["京都", "京都府"],
  ["大阪", "大阪府"], ["堺市", "大阪府"], ["神戸", "兵庫県"], ["岡山", "岡山県"],
  ["広島", "広島県"], ["北九州", "福岡県"], ["福岡", "福岡県"], ["熊本", "熊本県"],
  ...["千代田区", "新宿区", "文京区", "台東区", "墨田区", "江東区", "品川区", "目黒区", "大田区", "世田谷区", "渋谷区", "中野区", "杉並区", "豊島区", "荒川区", "板橋区", "練馬区", "足立区", "葛飾区", "江戸川区"].map(
    (w): [string, string] => [w, "東京都"],
  ),
];

/** 文字の中から都道府県を見つける（「東京」「大阪」のような省略や、大きな市の名前も拾う） */
export function findPrefecture(...texts: (string | null | undefined)[]): string | null {
  for (const raw of texts) {
    const t = (raw ?? "").trim();
    if (!t) continue;
    const full = PREFECTURES.find((p) => t.includes(p));
    if (full) return full;
  }
  for (const raw of texts) {
    const t = (raw ?? "").trim();
    if (!t) continue;
    const hit = CITY_TO_PREFECTURE.find(([w]) => t.includes(w));
    if (hit) return hit[1];
  }
  for (const raw of texts) {
    const t = (raw ?? "").trim();
    if (!t) continue;
    const short = PREFECTURES.find((p) => {
      const stem = p === "北海道" ? p : p.replace(/[都府県]$/, "");
      return stem.length >= 2 && t.startsWith(stem);
    });
    if (short) return short;
  }
  return null;
}

export function isPrefecture(v: unknown): v is string {
  return typeof v === "string" && (PREFECTURES as readonly string[]).includes(v);
}

function hm(v: unknown): string | null {
  const s = typeof v === "string" ? v.trim() : "";
  return s ? s.slice(0, 5) : null;
}

/** その日の公開中の出店予定とイベントを、都道府県ごとに集める（prefecture を渡すとその県だけ） */
export async function collectAreaDigest(
  admin: SupabaseClient,
  ymd: string,
  prefecture?: string,
): Promise<Map<string, AreaDigestItem[]>> {
  const byPref = new Map<string, AreaDigestItem[]>();
  const push = (item: AreaDigestItem) => {
    if (prefecture && item.prefecture !== prefecture) return;
    const list = byPref.get(item.prefecture) ?? [];
    list.push(item);
    byPref.set(item.prefecture, list);
  };

  // 出店予定（中止・調整中は除く。お店が公開中のものだけ）
  const { data: schedules } = await admin
    .from("store_schedules")
    .select("id, event_date, event_name, location, start_time, end_time, prefecture, stores!inner(id, name, kind, status, address, cover_image_url)")
    .eq("event_date", ymd)
    .eq("status", "scheduled")
    .eq("stores.status", "public")
    .limit(500);
  for (const r of (schedules ?? []) as Record<string, unknown>[]) {
    const store = (Array.isArray(r.stores) ? r.stores[0] : r.stores) as Record<string, unknown> | null;
    if (!store) continue;
    const isCar = store.kind === "kitchen_car";
    // キッチンカーは毎回場所が変わるので、お店の住所は使わない（ちがう県に届かないように）
    const pref =
      (isPrefecture(r.prefecture) ? r.prefecture : null) ??
      findPrefecture(r.location as string | null, r.event_name as string | null) ??
      (isCar ? null : findPrefecture(store.address as string | null));
    if (!pref) continue;
    push({
      kind: "schedule",
      id: String(r.id),
      title: String(store.name ?? ""),
      place: String(r.event_name ?? "") || null,
      startTime: hm(r.start_time),
      endTime: hm(r.end_time),
      imageUrl: (store.cover_image_url as string | null) ?? null,
      href: isCar ? `/kitchen-cars/${store.id}` : `/stores/${store.id}`,
      label: isCar ? "キッチンカー" : "お店",
      prefecture: pref,
    });
  }

  // イベント（その日にかかっているもの。サンプルは除く）
  const { data: events } = await admin
    .from("events")
    .select("id, title, date, end_date, start_time, end_time, prefecture, address, location, image_url, is_sample, salon_only")
    .in("status", [...PUBLIC_EVENT_STATUSES])
    .lte("date", ymd)
    .or(`end_date.gte.${ymd},and(end_date.is.null,date.eq.${ymd})`)
    .limit(500);
  for (const r of (events ?? []) as Record<string, unknown>[]) {
    if (r.is_sample || r.salon_only) continue;
    const pref =
      (isPrefecture(r.prefecture) ? r.prefecture : null) ??
      findPrefecture(r.address as string | null, r.location as string | null);
    if (!pref) continue;
    push({
      kind: "event",
      id: String(r.id),
      title: String(r.title ?? ""),
      place: (r.location as string | null) ?? null,
      startTime: hm(r.start_time),
      endTime: hm(r.end_time),
      imageUrl: (r.image_url as string | null) ?? null,
      href: `/events/${r.id}`,
      label: "イベント",
      prefecture: pref,
    });
  }

  for (const list of byPref.values()) {
    list.sort((a, b) => (a.startTime ?? "99").localeCompare(b.startTime ?? "99"));
  }
  return byPref;
}

/** 「12月17日（水）」 */
export function jpDateLabel(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const w = "日月火水木金土"[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${m}月${d}日（${w}）`;
}

/** お知らせの文面 */
export function buildAreaDigestMessage(prefecture: string, ymd: string, items: AreaDigestItem[]) {
  const cars = items.filter((i) => i.kind === "schedule").length;
  const events = items.length - cars;
  const parts = [cars ? `出店${cars}件` : null, events ? `イベント${events}件` : null].filter(Boolean).join("・");
  const title = `明日、${prefecture}で${parts}があります`;
  const names = items.slice(0, 3).map((i) => i.title);
  const rest = items.length - names.length;
  const body = `${names.join("、")}${rest > 0 ? ` ほか${rest}件` : ""}`;
  const link =
    items.length === 1 ? items[0].href : `/nearby?date=${ymd}&pref=${encodeURIComponent(prefecture)}`;
  return { title, body, link };
}
