import { randomInt } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * お店・キッチンカーのクーポン（受け取る → お店で使う）。1人1枚・1回だけ。
 * 表（store_coupons / store_coupon_claims）は service role からだけ読み書きする。
 * 呼ぶ側で「誰が・どのお店に」触ってよいかを確かめてから使うこと。
 */

export * from "@/lib/stores/coupon-shared";
import type { CouponClaim, CouponRedeemMode, CouponStatus, FeaturedCoupon, MyCouponItem, MyCouponState, PublicStoreCoupon, StoreCoupon, StoreCouponWithStats } from "@/lib/stores/coupon-shared";
import { COUPON_CONDITIONS_MAX, COUPON_DETAIL_MAX, COUPON_TITLE_MAX } from "@/lib/stores/coupon-shared";

type CouponRow = {
  id: string;
  store_id: string;
  title: string;
  detail: string | null;
  conditions: string | null;
  starts_on: string | null;
  ends_on: string | null;
  total_limit: number | null;
  redeem_mode: string;
  status: string;
  sort_order: number;
  created_at: string;
};

type ClaimRow = {
  id: string;
  coupon_id: string;
  code: string;
  nickname: string;
  claimed_at: string;
  used_at: string | null;
  used_by: string | null;
};

const COUPON_COLUMNS = "id, store_id, title, detail, conditions, starts_on, ends_on, total_limit, redeem_mode, status, sort_order, created_at";
const CLAIM_COLUMNS = "id, coupon_id, code, nickname, claimed_at, used_at, used_by";

function toCoupon(r: CouponRow): StoreCoupon {
  return {
    id: r.id,
    storeId: r.store_id,
    title: r.title,
    detail: r.detail,
    conditions: r.conditions,
    startsOn: r.starts_on,
    endsOn: r.ends_on,
    totalLimit: r.total_limit,
    redeemMode: r.redeem_mode === "staff" ? "staff" : "self",
    status: r.status === "hidden" ? "hidden" : "public",
    sortOrder: r.sort_order,
    createdAt: r.created_at,
  };
}

function toClaim(r: ClaimRow): CouponClaim {
  return {
    id: r.id,
    couponId: r.coupon_id,
    code: r.code,
    nickname: r.nickname,
    claimedAt: r.claimed_at,
    usedAt: r.used_at,
    usedBy: r.used_by === "staff" ? "staff" : r.used_by === "self" ? "self" : null,
  };
}

/** 今日（JST）の YYYY-MM-DD */
export function jstToday(now = new Date()): string {
  return new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
}

/** 今日、受け取れる・使える期間か */
export function couponInPeriod(c: Pick<StoreCoupon, "startsOn" | "endsOn">, today = jstToday()): boolean {
  if (c.startsOn && today < c.startsOn) return false;
  if (c.endsOn && today > c.endsOn) return false;
  return true;
}

/** 表の準備ができていないとき（本番に表を足す前）に、ページ全体を落とさないため */
function isMissingTable(message: string | undefined): boolean {
  return Boolean(message && /store_coupon/.test(message) && /(does not exist|schema cache|Could not find)/i.test(message));
}

// ── 入力 ──────────────────────────────

export type CouponInput = {
  title?: string;
  detail?: string | null;
  conditions?: string | null;
  startsOn?: string | null;
  endsOn?: string | null;
  totalLimit?: number | null;
  redeemMode?: CouponRedeemMode;
  status?: CouponStatus;
};

function cleanText(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.replace(/\r\n/g, "\n").trim();
  return t ? t.slice(0, max) : null;
}

function cleanDate(v: unknown): string | null {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

/** 送られてきた値を整える。エラーのときは文字で返す */
export function parseCouponInput(body: Record<string, unknown>, partial: boolean): CouponInput | string {
  const out: CouponInput = {};
  if (!partial || "title" in body) {
    const title = cleanText(body.title, COUPON_TITLE_MAX);
    if (!title) return "クーポンの名前を入れてください";
    out.title = title;
  }
  if ("detail" in body) out.detail = cleanText(body.detail, COUPON_DETAIL_MAX);
  if ("conditions" in body) out.conditions = cleanText(body.conditions, COUPON_CONDITIONS_MAX);
  if ("startsOn" in body) out.startsOn = cleanDate(body.startsOn);
  if ("endsOn" in body) out.endsOn = cleanDate(body.endsOn);
  if (out.startsOn && out.endsOn && out.endsOn < out.startsOn) return "終わりの日は、始まりの日より後にしてください";
  if ("totalLimit" in body) {
    const n = body.totalLimit === null || body.totalLimit === "" ? null : Number(body.totalLimit);
    if (n !== null && (!Number.isInteger(n) || n < 1 || n > 100000)) return "先着の枚数は1〜100000で入れてください";
    out.totalLimit = n;
  }
  if ("redeemMode" in body) out.redeemMode = body.redeemMode === "staff" ? "staff" : "self";
  if ("status" in body) out.status = body.status === "hidden" ? "hidden" : "public";
  return out;
}

function toRow(input: CouponInput): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  if (input.title !== undefined) row.title = input.title;
  if (input.detail !== undefined) row.detail = input.detail;
  if (input.conditions !== undefined) row.conditions = input.conditions;
  if (input.startsOn !== undefined) row.starts_on = input.startsOn;
  if (input.endsOn !== undefined) row.ends_on = input.endsOn;
  if (input.totalLimit !== undefined) row.total_limit = input.totalLimit;
  if (input.redeemMode !== undefined) row.redeem_mode = input.redeemMode;
  if (input.status !== undefined) row.status = input.status;
  return row;
}

// ── お店側 ──────────────────────────────

async function countClaims(admin: SupabaseClient, couponIds: string[]): Promise<Map<string, { claimed: number; used: number }>> {
  const out = new Map<string, { claimed: number; used: number }>();
  if (couponIds.length === 0) return out;
  const { data, error } = await admin.from("store_coupon_claims").select("coupon_id, used_at").in("coupon_id", couponIds);
  if (error) throw new Error(error.message);
  for (const r of (data ?? []) as { coupon_id: string; used_at: string | null }[]) {
    const cur = out.get(r.coupon_id) ?? { claimed: 0, used: 0 };
    cur.claimed += 1;
    if (r.used_at) cur.used += 1;
    out.set(r.coupon_id, cur);
  }
  return out;
}

export async function listStoreCouponsWithStats(admin: SupabaseClient, storeId: string): Promise<StoreCouponWithStats[] | null> {
  const { data, error } = await admin
    .from("store_coupons")
    .select(COUPON_COLUMNS)
    .eq("store_id", storeId)
    .order("sort_order")
    .order("created_at");
  if (error) {
    if (isMissingTable(error.message)) return null;
    throw new Error(error.message);
  }
  const coupons = ((data ?? []) as CouponRow[]).map(toCoupon);
  const counts = await countClaims(admin, coupons.map((c) => c.id));
  return coupons.map((c) => ({ ...c, ...(counts.get(c.id) ?? { claimed: 0, used: 0 }) }));
}

export async function createStoreCoupon(admin: SupabaseClient, storeId: string, input: CouponInput): Promise<StoreCoupon> {
  const { count } = await admin.from("store_coupons").select("id", { count: "exact", head: true }).eq("store_id", storeId);
  const { data, error } = await admin
    .from("store_coupons")
    .insert({ store_id: storeId, ...toRow(input), sort_order: count ?? 0 })
    .select(COUPON_COLUMNS)
    .single();
  if (error) throw new Error(error.message);
  return toCoupon(data as CouponRow);
}

export async function getStoreCoupon(admin: SupabaseClient, couponId: string): Promise<StoreCoupon | null> {
  const { data, error } = await admin.from("store_coupons").select(COUPON_COLUMNS).eq("id", couponId).maybeSingle();
  if (error) {
    if (isMissingTable(error.message)) return null;
    throw new Error(error.message);
  }
  return data ? toCoupon(data as CouponRow) : null;
}

export async function updateStoreCoupon(admin: SupabaseClient, couponId: string, input: CouponInput): Promise<StoreCoupon> {
  const { data, error } = await admin
    .from("store_coupons")
    .update({ ...toRow(input), updated_at: new Date().toISOString() })
    .eq("id", couponId)
    .select(COUPON_COLUMNS)
    .single();
  if (error) throw new Error(error.message);
  return toCoupon(data as CouponRow);
}

export async function deleteStoreCoupon(admin: SupabaseClient, couponId: string): Promise<void> {
  const { error } = await admin.from("store_coupons").delete().eq("id", couponId);
  if (error) throw new Error(error.message);
}

export async function listCouponClaims(admin: SupabaseClient, couponId: string): Promise<CouponClaim[]> {
  const { data, error } = await admin
    .from("store_coupon_claims")
    .select(CLAIM_COLUMNS)
    .eq("coupon_id", couponId)
    .order("claimed_at", { ascending: false })
    .limit(1000);
  if (error) throw new Error(error.message);
  return ((data ?? []) as ClaimRow[]).map(toClaim);
}

/** お店が使用済みにする */
export async function markClaimUsedByStaff(admin: SupabaseClient, couponId: string, claimId: string): Promise<CouponClaim | null> {
  const { data, error } = await admin
    .from("store_coupon_claims")
    .update({ used_at: new Date().toISOString(), used_by: "staff" })
    .eq("id", claimId)
    .eq("coupon_id", couponId)
    .is("used_at", null)
    .select(CLAIM_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toClaim(data as ClaimRow) : null;
}

// ── お客さん側 ──────────────────────────────

/** お店のページに出すクーポン（公開中・期間内・残りあり） */
export async function listPublicStoreCoupons(admin: SupabaseClient, storeId: string): Promise<PublicStoreCoupon[]> {
  const { data, error } = await admin
    .from("store_coupons")
    .select(COUPON_COLUMNS)
    .eq("store_id", storeId)
    .eq("status", "public")
    .order("sort_order")
    .order("created_at");
  if (error) {
    if (isMissingTable(error.message)) return [];
    console.error("listPublicStoreCoupons:", error.message);
    return [];
  }
  const today = jstToday();
  const coupons = ((data ?? []) as CouponRow[]).map(toCoupon).filter((c) => !c.endsOn || today <= c.endsOn);
  const limited = coupons.filter((c) => c.totalLimit != null);
  const counts = limited.length ? await countClaims(admin, limited.map((c) => c.id)).catch(() => new Map()) : new Map();
  return coupons.map((c) => ({
    id: c.id,
    title: c.title,
    detail: c.detail,
    conditions: c.conditions,
    startsOn: c.startsOn,
    endsOn: c.endsOn,
    totalLimit: c.totalLimit,
    redeemMode: c.redeemMode,
    remaining: c.totalLimit != null ? Math.max(0, c.totalLimit - (counts.get(c.id)?.claimed ?? 0)) : null,
  }));
}

/** このお店で、自分が受け取ったクーポン */
export async function listMyStoreClaims(admin: SupabaseClient, storeId: string, profileId: string): Promise<CouponClaim[]> {
  const { data: coupons, error } = await admin.from("store_coupons").select("id").eq("store_id", storeId);
  if (error) {
    if (isMissingTable(error.message)) return [];
    throw new Error(error.message);
  }
  const ids = ((coupons ?? []) as { id: string }[]).map((c) => c.id);
  if (ids.length === 0) return [];
  const { data, error: e2 } = await admin.from("store_coupon_claims").select(CLAIM_COLUMNS).eq("profile_id", profileId).in("coupon_id", ids);
  if (e2) throw new Error(e2.message);
  return ((data ?? []) as ClaimRow[]).map(toClaim);
}

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 0/O・1/I は使わない

function newCode(): string {
  let s = "";
  for (let i = 0; i < 6; i++) s += CODE_CHARS[randomInt(CODE_CHARS.length)];
  return s;
}

export type ClaimResult = { ok: true; claim: CouponClaim } | { ok: false; status: number; error: string };

/** 受け取る（もう受け取っていれば、そのクーポンを返す） */
export async function claimStoreCoupon(
  admin: SupabaseClient,
  coupon: StoreCoupon,
  profileId: string,
  nickname: string,
): Promise<ClaimResult> {
  const { data: existing } = await admin
    .from("store_coupon_claims")
    .select(CLAIM_COLUMNS)
    .eq("coupon_id", coupon.id)
    .eq("profile_id", profileId)
    .maybeSingle();
  if (existing) return { ok: true, claim: toClaim(existing as ClaimRow) };

  if (coupon.status !== "public") return { ok: false, status: 404, error: "このクーポンは見つかりません" };
  if (!couponInPeriod(coupon)) {
    return { ok: false, status: 400, error: coupon.startsOn && jstToday() < coupon.startsOn ? "まだ受け取れる期間ではありません" : "受け取れる期間が終わりました" };
  }
  if (coupon.totalLimit != null) {
    const { count } = await admin.from("store_coupon_claims").select("id", { count: "exact", head: true }).eq("coupon_id", coupon.id);
    if ((count ?? 0) >= coupon.totalLimit) return { ok: false, status: 409, error: "先着の枚数に達しました" };
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const { data, error } = await admin
      .from("store_coupon_claims")
      .insert({ coupon_id: coupon.id, profile_id: profileId, code: newCode(), nickname: nickname.slice(0, 40) })
      .select(CLAIM_COLUMNS)
      .single();
    if (!error) return { ok: true, claim: toClaim(data as ClaimRow) };
    if (/coupon_id, profile_id|store_coupon_claims_coupon_id_profile_id_key/.test(error.message)) {
      const { data: again } = await admin
        .from("store_coupon_claims")
        .select(CLAIM_COLUMNS)
        .eq("coupon_id", coupon.id)
        .eq("profile_id", profileId)
        .maybeSingle();
      if (again) return { ok: true, claim: toClaim(again as ClaimRow) };
    }
    if (!/duplicate key/.test(error.message)) throw new Error(error.message);
  }
  return { ok: false, status: 500, error: "受け取れませんでした。もう一度お試しください" };
}

/** お客さんが自分で使う（お店が「自分で使える」にしているときだけ） */
export async function redeemStoreCouponBySelf(admin: SupabaseClient, coupon: StoreCoupon, profileId: string): Promise<ClaimResult> {
  if (coupon.redeemMode !== "self") return { ok: false, status: 400, error: "このクーポンは、お店の方がコードを確かめて使います" };
  if (!couponInPeriod(coupon)) return { ok: false, status: 400, error: "使える期間ではありません" };
  const { data, error } = await admin
    .from("store_coupon_claims")
    .update({ used_at: new Date().toISOString(), used_by: "self" })
    .eq("coupon_id", coupon.id)
    .eq("profile_id", profileId)
    .is("used_at", null)
    .select(CLAIM_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return { ok: false, status: 409, error: "使用済みか、まだ受け取っていません" };
  return { ok: true, claim: toClaim(data as ClaimRow) };
}

/**
 * 自分が受け取ったクーポン（全部のお店）。マイページの「クーポン」で出す。
 * 使える → これから → 使い終わり・期限切れ・配布をやめた の順。
 */
export async function listMyCoupons(admin: SupabaseClient, profileId: string): Promise<MyCouponItem[]> {
  const { data: claimRows, error } = await admin
    .from("store_coupon_claims")
    .select(CLAIM_COLUMNS)
    .eq("profile_id", profileId)
    .order("claimed_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(error.message);
  const claims = ((claimRows ?? []) as ClaimRow[]).map(toClaim);
  if (claims.length === 0) return [];

  const couponIds = [...new Set(claims.map((c) => c.couponId))];
  const { data: couponRows, error: cErr } = await admin.from("store_coupons").select(COUPON_COLUMNS).in("id", couponIds);
  if (cErr) throw new Error(cErr.message);
  const coupons = new Map(((couponRows ?? []) as CouponRow[]).map((r) => [r.id, toCoupon(r)]));

  const storeIds = [...new Set([...coupons.values()].map((c) => c.storeId))];
  const { data: storeRows } = storeIds.length
    ? await admin.from("stores").select("id, name, kind, status, cover_image_url").in("id", storeIds)
    : { data: [] };
  const stores = new Map(
    ((storeRows ?? []) as { id: string; name: string | null; kind: string | null; status: string | null; cover_image_url: string | null }[]).map((s) => [s.id, s]),
  );

  const today = jstToday();
  const order: Record<string, number> = { usable: 0, notYet: 1, used: 2, expired: 3, stopped: 4 };
  const items: MyCouponItem[] = [];
  for (const claim of claims) {
    const c = coupons.get(claim.couponId);
    if (!c) continue;
    const s = stores.get(c.storeId);
    if (!s) continue;
    const kind = s.kind ?? "store";
    const state: MyCouponState = claim.usedAt
      ? "used"
      : c.endsOn && today > c.endsOn
        ? "expired"
        : c.status !== "public" || s.status !== "public"
          ? "stopped"
          : c.startsOn && today < c.startsOn
            ? "notYet"
            : "usable";
    items.push({
      claim,
      coupon: {
        id: c.id,
        title: c.title,
        detail: c.detail,
        conditions: c.conditions,
        startsOn: c.startsOn,
        endsOn: c.endsOn,
        totalLimit: c.totalLimit,
        redeemMode: c.redeemMode,
        remaining: null,
      },
      store: {
        id: s.id,
        name: s.name ?? "お店",
        kind,
        coverImageUrl: s.cover_image_url,
        href: kind === "kitchen_car" ? `/kitchen-cars/${s.id}` : `/stores/${s.id}`,
      },
      state,
    });
  }
  items.sort((a, b) => order[a.state] - order[b.state]);
  return items;
}

// ── ホーム ──────────────────────────────

/**
 * ホームに出すクーポン（公開中のお店の、公開中・期間内・残りありのもの）。
 * 1つのお店から1枚だけ（並びの先頭）。終わりが近い順、次に新しい順。
 */
export async function listFeaturedCoupons(admin: SupabaseClient, limit = 10): Promise<FeaturedCoupon[]> {
  const { data, error } = await admin
    .from("store_coupons")
    .select(`${COUPON_COLUMNS}, stores!inner(id, name, kind, status, cover_image_url, address, access_note)`)
    .eq("status", "public")
    .eq("stores.status", "public")
    .order("sort_order")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) {
    if (!isMissingTable(error.message)) console.error("listFeaturedCoupons:", error.message);
    return [];
  }
  type Joined = CouponRow & {
    stores: { id: string; name: string; kind: string; cover_image_url: string | null; address: string | null; access_note: string | null } | null;
  };
  const today = jstToday();
  const rows = ((data ?? []) as unknown as Joined[]).filter((r) => r.stores && (!r.ends_on || today <= r.ends_on));
  const limited = rows.filter((r) => r.total_limit != null);
  const counts = limited.length ? await countClaims(admin, limited.map((r) => r.id)).catch(() => new Map()) : new Map();

  const seen = new Set<string>();
  const out: FeaturedCoupon[] = [];
  for (const r of rows) {
    const s = r.stores!;
    if (seen.has(s.id)) continue;
    const remaining = r.total_limit != null ? Math.max(0, r.total_limit - (counts.get(r.id)?.claimed ?? 0)) : null;
    if (remaining === 0) continue;
    seen.add(s.id);
    out.push({
      id: r.id,
      title: r.title,
      startsOn: r.starts_on,
      endsOn: r.ends_on,
      remaining,
      store: {
        id: s.id,
        name: s.name,
        kind: s.kind,
        coverImageUrl: s.cover_image_url,
        href: s.kind === "kitchen_car" ? `/kitchen-cars/${s.id}` : `/stores/${s.id}`,
        areaLabel: s.address?.replace(/^〒?\s*\d{3}-?\d{4}\s*/, "").slice(0, 18) || s.access_note?.slice(0, 16) || null,
      },
    });
  }
  // 使える期間が始まっているものを先に・終わりが近い順
  out.sort((a, b) => {
    const as = a.startsOn && today < a.startsOn ? 1 : 0;
    const bs = b.startsOn && today < b.startsOn ? 1 : 0;
    if (as !== bs) return as - bs;
    return (a.endsOn ?? "9999").localeCompare(b.endsOn ?? "9999");
  });
  return out.slice(0, limit);
}
