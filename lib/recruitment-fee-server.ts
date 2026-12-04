import type { SupabaseClient } from "@supabase/supabase-js";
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
