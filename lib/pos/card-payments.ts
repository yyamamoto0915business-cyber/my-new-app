import Stripe from "stripe";

export type CardPaymentsStatus = "active" | "pending" | "inactive" | "unknown";

/**
 * iPhone のタッチ決済は主催者の受取アカウントでお金を受ける（on_behalf_of）ので、
 * 受取アカウントに「カード払いを受ける」機能（card_payments）が要る。
 * まだ申し込んでいなければ申し込み、今の状態を返す（2026-12-08：以前の受取アカウントは transfers だけだった）。
 */
export async function ensureCardPayments(stripe: Stripe, accountId: string): Promise<CardPaymentsStatus> {
  try {
    const account = await stripe.accounts.retrieve(accountId);
    const current = account.capabilities?.card_payments;
    if (current === "active" || current === "pending") return current;
    const updated = await stripe.accounts.update(accountId, {
      capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
    });
    const next = updated.capabilities?.card_payments;
    return next === "active" || next === "pending" ? next : "inactive";
  } catch (e) {
    console.warn("ensureCardPayments:", e instanceof Error ? e.message : e);
    return "unknown";
  }
}
