import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { createClient } from "@/lib/supabase/server";
import { getApiUser } from "@/lib/api-auth";
import { getOwnOrganizerId } from "@/lib/organizer/team";
import { getOrganizerByProfileId } from "@/lib/db/organizers";
import { getStripe } from "@/lib/stripe";

export const dynamic = "force-dynamic";

export type PayoutSummary = {
  bank: { bankName: string | null; last4: string; holder: string | null } | null;
  schedule: {
    interval: "manual" | "daily" | "weekly" | "monthly" | string;
    weeklyAnchor: string | null;
    weeklyPayoutDays: string[];
    monthlyAnchor: number | null;
    monthlyPayoutDays: number[];
    delayDays: number | null;
  } | null;
  /** 振込を待っている売上（まだ振り込めない）／振り込める残高（円） */
  pending: number;
  available: number;
  /** これから・最近の振込（新しい順、最大5件） */
  payouts: { id: string; amount: number; arrivalDate: string; status: string }[];
};

function jpy(list: Stripe.Balance.Available[] | Stripe.Balance.Pending[] | undefined): number {
  return (list ?? []).filter((b) => b.currency === "jpy").reduce((s, b) => s + b.amount, 0);
}

/**
 * GET: 受取設定が済んだ主催者の、振込先の口座・振込のタイミング・残高・最近の振込。
 * Stripe の画面へ移らずに、MachiGlyph の中で確かめられるようにする。受取設定はオーナーだけ。
 */
export async function GET() {
  const stripe = getStripe();
  if (!stripe) return NextResponse.json({ error: "Stripeが設定されていません" }, { status: 503 });
  const user = await getApiUser();
  if (!user) return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
  const supabase = await createClient();
  if (!supabase) return NextResponse.json({ error: "データベースに接続できません" }, { status: 503 });
  const organizerId = await getOwnOrganizerId(supabase, user.id);
  if (!organizerId) return NextResponse.json({ error: "主催者登録が必要です" }, { status: 403 });
  const organizer = await getOrganizerByProfileId(supabase, user.id);
  const accountId = organizer?.stripe_account_id;
  if (!accountId) return NextResponse.json({ error: "受取設定がまだです" }, { status: 400 });

  try {
    const [account, balance, payouts] = await Promise.all([
      stripe.accounts.retrieve(accountId),
      stripe.balance.retrieve({}, { stripeAccount: accountId }),
      stripe.payouts.list({ limit: 5 }, { stripeAccount: accountId }),
    ]);

    let bank: PayoutSummary["bank"] = null;
    const ext = (account.external_accounts?.data ?? []) as (Stripe.BankAccount | Stripe.Card)[];
    const ba = (ext.find((e) => e.object === "bank_account" && (e as Stripe.BankAccount).default_for_currency) ??
      ext.find((e) => e.object === "bank_account")) as Stripe.BankAccount | undefined;
    if (ba) bank = { bankName: ba.bank_name ?? null, last4: ba.last4, holder: ba.account_holder_name ?? null };

    const s = account.settings?.payouts?.schedule;
    const schedule: PayoutSummary["schedule"] = s
      ? {
          interval: s.interval,
          weeklyAnchor: s.weekly_anchor ?? null,
          weeklyPayoutDays: ((s as { weekly_payout_days?: string[] }).weekly_payout_days ?? []) as string[],
          monthlyAnchor: s.monthly_anchor ?? null,
          monthlyPayoutDays: ((s as { monthly_payout_days?: number[] }).monthly_payout_days ?? []) as number[],
          delayDays: s.delay_days ?? null,
        }
      : null;

    const summary: PayoutSummary = {
      bank,
      schedule,
      pending: jpy(balance.pending),
      available: jpy(balance.available),
      payouts: payouts.data
        .filter((p) => p.currency === "jpy")
        .map((p) => ({
          id: p.id,
          amount: p.amount,
          arrivalDate: new Date(p.arrival_date * 1000).toISOString(),
          status: p.status,
        })),
    };
    return NextResponse.json(summary, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("payout-summary:", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "振込の情報を読めませんでした" }, { status: 502 });
  }
}
