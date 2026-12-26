import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * お店のページの「体験のプラン」（store_booking_plans）。
 * じゃらん 遊び・体験予約のプランを、料金・時間と一緒に並べる。押すとそのプランのページへ直接進む（バリューコマース経由のリンク）。
 * 予約と支払いはじゃらんで行う。サイトでは持たない。
 */
export type StoreBookingPlan = {
  title: string;
  /** 例「大人 2,500円〜」 */
  price: string;
  /** 例「1時間30分」 */
  duration: string;
  url: string;
};

/** 出してよいリンク：バリューコマース経由で、行き先がじゃらんの体験のプラン */
const VC_PREFIX = "https://ck.jp.ap.valuecommerce.com/servlet/referral?";
const JALAN_PLAN = /^https:\/\/www\.jalan\.net\/kankou\/spt_[A-Za-z0-9]{1,40}\/activity\/[A-Za-z0-9]{1,40}\/?$/;

export function isAllowedPlanUrl(url: string): boolean {
  if (!url.startsWith(VC_PREFIX)) return false;
  try {
    const target = new URL(url).searchParams.get("vc_url");
    return !!target && JALAN_PLAN.test(target);
  } catch {
    return false;
  }
}

export const MAX_BOOKING_PLANS = 8;

function clip(s: unknown, n: number): string {
  return typeof s === "string" ? s.trim().slice(0, n) : "";
}

export function parseBookingPlans(raw: unknown): StoreBookingPlan[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((p) => {
      const o = (p ?? {}) as Record<string, unknown>;
      return { title: clip(o.title, 60), price: clip(o.price, 30), duration: clip(o.duration, 20), url: clip(o.url, 600) };
    })
    .filter((p) => p.title && isAllowedPlanUrl(p.url))
    .slice(0, MAX_BOOKING_PLANS);
}

export async function loadStoreBookingPlans(admin: SupabaseClient | null, storeId: string): Promise<StoreBookingPlan[]> {
  if (!admin) return [];
  const { data, error } = await admin.from("store_booking_plans").select("plans").eq("store_id", storeId).maybeSingle();
  if (error || !data) return [];
  return parseBookingPlans((data as { plans: unknown }).plans);
}

/**
 * じゃらんのプランの名前を、お店のページで読みやすい長さに整える。
 * 「★女性特典！★」「≪じゃらん限定！≫」のような飾りや宣伝の言葉を外し、記号をまとめる。
 */
export function tidyJalanPlanTitle(title: string): string {
  let t = title
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
    // 日付だけのかっこ（【2027/1/10〜4/4】〈2027年〉など）と、宣伝の飾り（★…★・≪…≫）は外す
    .replace(/[【〈<＜(（\[［][\d\s/／年月日〜～~\-－・.,、上中下旬頃以降開催予定度]*[】〉>＞)）\]］]/g, " ")
    // 名前の中の「/90分/2500円」は、料金と時間の行と重なるので外す
    .replace(/[/／]\s*\d+\s*(?:分|時間(?:半)?)(?=[/／\s]|$)/g, " ")
    .replace(/[/／]\s*[\d,]+\s*円/g, " ")
    .replace(/★[^★]{0,30}★/g, " ")
    .replace(/[≪《][^≫》]{0,30}[≫》]/g, " ")
    // ほかのかっこや記号は区切りにする（【新春コース】のような中身は残す）
    .replace(/[【】〈〉≪≫《》［］\[\]＼／☆★♪◆◇■□●○◎※！!]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s、。・,.〜～\-]+|[\s、・,〜～\-]+$/g, "")
    .trim();
  if (t.length > 40) t = `${t.slice(0, 39)}…`;
  return t;
}
