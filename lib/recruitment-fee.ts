import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * 出店者募集の出店料（アプリでのカード払い）。
 * - 承認したお店にだけ支払いを頼む
 * - お金は主催者の口座（Stripe Connect）へ。MachiGlyph の手数料は 5%（最低額なし）。出店料に上乗せせず、主催者の受け取りから引く
 */
export const VENDOR_FEE_PLATFORM_RATE = 0.05;

/** Stripe のカード払いの下限（円） */
export const VENDOR_FEE_MIN_YEN = 50;

export function calcVendorFee(amountYen: number): { platformFee: number; organizerNet: number } {
  const platformFee = Math.round(amountYen * VENDOR_FEE_PLATFORM_RATE);
  return { platformFee, organizerNet: amountYen - platformFee };
}

export type RefundPolicy = "full" | "none" | "custom";

export const REFUND_POLICY_LABEL: Record<RefundPolicy, string> = {
  full: "中止のときは全額返金",
  none: "中止のときも返金なし",
  custom: "返金の決まりは下のとおり",
};

export function refundPolicyText(policy: RefundPolicy | null | undefined, note: string | null | undefined): string | null {
  if (!policy) return null;
  if (policy === "custom") return note?.trim() || null;
  return REFUND_POLICY_LABEL[policy] + (note?.trim() ? `（${note.trim()}）` : "");
}

export type FeePaymentStatus = "paid" | "refunded";

export type FeePayment = {
  id: string;
  applicationId: string;
  userId: string;
  amount: number;
  platformFee: number;
  status: FeePaymentStatus;
  paidAt: string;
  refundedAt: string | null;
  paymentIntentId: string | null;
};

type Row = {
  id: string;
  application_id: string;
  user_id: string;
  amount: number;
  platform_fee: number;
  status: FeePaymentStatus;
  paid_at: string;
  refunded_at: string | null;
  stripe_payment_intent_id: string | null;
};

function toPayment(r: Row): FeePayment {
  return {
    id: r.id,
    applicationId: r.application_id,
    userId: r.user_id,
    amount: r.amount,
    platformFee: r.platform_fee,
    status: r.status,
    paidAt: r.paid_at,
    refundedAt: r.refunded_at,
    paymentIntentId: r.stripe_payment_intent_id,
  };
}

const COLUMNS = "id, application_id, user_id, amount, platform_fee, status, paid_at, refunded_at, stripe_payment_intent_id";

/**
 * 応募ごとの支払い（いちばん新しいもの）。支払い済みがあればそれを優先する。
 * 読めるのは払った本人と主催者（RLS）。
 */
export async function loadFeePaymentsByApplication(
  db: SupabaseClient,
  recruitmentId: string
): Promise<Map<string, FeePayment>> {
  const { data } = await db
    .from("recruitment_fee_payments")
    .select(COLUMNS)
    .eq("recruitment_id", recruitmentId)
    .order("paid_at", { ascending: false });
  const map = new Map<string, FeePayment>();
  for (const r of (data ?? []) as Row[]) {
    const p = toPayment(r);
    const cur = map.get(p.applicationId);
    if (!cur || (cur.status !== "paid" && p.status === "paid")) map.set(p.applicationId, p);
  }
  return map;
}

export async function loadFeePaymentForApplication(
  db: SupabaseClient,
  applicationId: string
): Promise<FeePayment | null> {
  const { data } = await db
    .from("recruitment_fee_payments")
    .select(COLUMNS)
    .eq("application_id", applicationId)
    .order("paid_at", { ascending: false });
  const rows = ((data ?? []) as Row[]).map(toPayment);
  return rows.find((p) => p.status === "paid") ?? rows[0] ?? null;
}

/** 承認済み（出店が決まった）とみなす応募の状態 */
export const FEE_DUE_STATUSES = new Set(["accepted", "confirmed", "checked_in", "completed"]);
