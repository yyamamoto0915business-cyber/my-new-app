import type { SupabaseClient } from "@supabase/supabase-js";
import type Stripe from "stripe";
import { createNotification } from "@/lib/db/notifications";
import { notifyOrganizerTeam } from "@/lib/organizer/notify-team";

/**
 * Stripe の「支払い完了」を受けて、出店料の支払いを記録する（管理用の接続で呼ぶ）。
 * 同じ支払いの通知が何度来ても、1行だけにする。
 */
export async function recordVendorFeePaid(
  admin: SupabaseClient,
  input: {
    sessionId: string;
    paymentIntentId: string | null;
    amount: number;
    meta: Record<string, string>;
    /** 2回目の支払いを返金するのに使う */
    stripe?: Stripe | null;
  }
): Promise<void> {
  const { recruitmentId, applicationId, organizerId, userId } = input.meta;
  if (!recruitmentId || !applicationId || !organizerId || !userId) return;
  const platformFee = Math.max(0, parseInt(input.meta.platformFeeJpy ?? "0", 10) || 0);

  const { data: existing, error: lookupError } = await admin
    .from("recruitment_fee_payments")
    .select("id")
    .eq("stripe_checkout_session_id", input.sessionId)
    .maybeSingle();
  if (lookupError) throw lookupError;
  if (existing) return;

  // 同じお店がすでに払っていたら（2つの画面で払ったなど）、2回目はすぐ全額返金して、返金済みとして残す
  const { data: alreadyPaid } = await admin
    .from("recruitment_fee_payments")
    .select("id")
    .eq("application_id", applicationId)
    .eq("status", "paid")
    .limit(1);
  if ((alreadyPaid ?? []).length > 0 && input.paymentIntentId && input.stripe) {
    try {
      await input.stripe.refunds.create({
        payment_intent: input.paymentIntentId,
        reverse_transfer: true,
        refund_application_fee: true,
        metadata: { type: "vendor_fee", reason: "duplicate", applicationId },
      });
    } catch (e) {
      console.error("vendor fee duplicate refund:", e);
    }
    const now = new Date().toISOString();
    await admin.from("recruitment_fee_payments").insert({
      recruitment_id: recruitmentId,
      application_id: applicationId,
      organizer_id: organizerId,
      user_id: userId,
      amount: input.amount,
      platform_fee: platformFee,
      status: "refunded",
      refunded_at: now,
      stripe_checkout_session_id: input.sessionId,
      stripe_payment_intent_id: input.paymentIntentId,
    });
    try {
      await createNotification(admin, userId, "system_message", "2回目のお支払いを返金しました", {
        body: "出店料はすでにお支払い済みだったため、あとのお支払いを全額返金しました。カード会社によって、戻るまで数日かかることがあります。",
        link: `/volunteer/${recruitmentId}/fee`,
      });
    } catch {
      /* 通知が届かなくても返金は済んでいる */
    }
    return;
  }

  const { error } = await admin.from("recruitment_fee_payments").insert({
    recruitment_id: recruitmentId,
    application_id: applicationId,
    organizer_id: organizerId,
    user_id: userId,
    amount: input.amount,
    platform_fee: platformFee,
    status: "paid",
    stripe_checkout_session_id: input.sessionId,
    stripe_payment_intent_id: input.paymentIntentId,
  });
  if (error) throw error;

  // 知らせる（届かなくても記録は残す）
  try {
    const [{ data: rec }, { data: app }] = await Promise.all([
      admin.from("recruitments").select("title").eq("id", recruitmentId).maybeSingle(),
      admin.from("recruitment_applications").select("user_id").eq("id", applicationId).maybeSingle(),
    ]);
    const title = (rec as { title?: string } | null)?.title ?? "出店者募集";
    const { data: prof } = await admin
      .from("profiles")
      .select("display_name")
      .eq("id", (app as { user_id?: string } | null)?.user_id ?? userId)
      .maybeSingle();
    const name = (prof as { display_name?: string | null } | null)?.display_name?.trim() || "出店者";
    await notifyOrganizerTeam(organizerId, {
      title: "出店料が支払われました",
      body: `${name}さんが「${title}」の出店料 ¥${input.amount.toLocaleString("ja-JP")} を支払いました。`,
      link: `/organizer/recruitments/${recruitmentId}`,
    });
    await createNotification(admin, userId, "system_message", "出店料のお支払いが完了しました", {
      body: `「${title}」の出店料 ¥${input.amount.toLocaleString("ja-JP")} を受け付けました。当日をお楽しみに。`,
      link: `/volunteer/${recruitmentId}/fee`,
    });
  } catch (e) {
    console.error("recordVendorFeePaid notify:", e);
  }
}

/** 全額返金されたら「返金済み」にする */
export async function markVendorFeeRefunded(admin: SupabaseClient, paymentIntentId: string): Promise<void> {
  const now = new Date().toISOString();
  await admin
    .from("recruitment_fee_payments")
    .update({ status: "refunded", refunded_at: now, updated_at: now })
    .eq("stripe_payment_intent_id", paymentIntentId)
    .eq("status", "paid");
}

/** 主催者の売上の受取設定（Stripe Connect）ができているか。本人以外は読めないので管理用の接続で見る */
export async function isOrganizerFeeReady(admin: SupabaseClient | null, organizerId: string | null | undefined): Promise<boolean> {
  if (!admin || !organizerId) return false;
  const { data } = await admin
    .from("organizers")
    .select("stripe_account_id, stripe_account_charges_enabled")
    .eq("id", organizerId)
    .maybeSingle();
  const o = data as { stripe_account_id?: string | null; stripe_account_charges_enabled?: boolean | null } | null;
  return Boolean(o?.stripe_account_id && o?.stripe_account_charges_enabled);
}
