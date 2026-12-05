import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getApiUser } from "@/lib/api-auth";
import { getOrganizerIdByProfileId } from "@/lib/db/recruitments-mvp";
import {
  getMonthlyPublishedCount,
  FREE_PLAN_NORMAL_SLOTS,
  FOUNDER_BONUS_SLOTS,
  isPaidOrganizerWithPlanState,
  getOrganizerPlanTierWithPlanState,
  isTeamPlanWithPlanState,
} from "@/lib/billing";
import { isStripeServerConfigured } from "@/lib/stripe";
import { refreshConnectFlagsIfPending } from "@/lib/organizer/connect-sync";
import { getStripeTerminalLocationId } from "@/lib/pos/tap-app";

/**
 * GET: 主催者の課金・特典・公開枠情報
 */
export async function GET() {
  try {
    const user = await getApiUser();
    if (!user) {
      return NextResponse.json({ error: "ログインが必要です" }, { status: 401 });
    }

    const supabase = await createClient();
    if (!supabase) {
      return NextResponse.json({ error: "データベースに接続できません" }, { status: 503 });
    }

    const organizerId = await getOrganizerIdByProfileId(supabase, user.id);
    if (!organizerId) {
      return NextResponse.json({ error: "主催者登録が必要です" }, { status: 403 });
    }

    const { data: organizer } = await supabase
      .from("organizers")
      .select("*")
      .eq("id", organizerId)
      .single();

    if (!organizer) {
      return NextResponse.json({ error: "主催者情報を取得できません" }, { status: 500 });
    }
    // 受け取り設定がまだの記録なら、Stripe に今の状態を聞いて合わせる（設定を終えて戻ってきたとき用）
    const connect = await refreshConnectFlagsIfPending(organizer);
    organizer.stripe_account_charges_enabled = connect.chargesEnabled;
    organizer.stripe_account_details_submitted = connect.detailsSubmitted;

    const { data: planState } = await supabase
      .from("organizer_plan_state")
      .select("stripe_status, manual_grant_active, manual_grant_plan, manual_grant_expires_at")
      .eq("organizer_id", organizerId)
      .maybeSingle();

    /** plan_state 未移行・部分的な行でも、主催レイアウトと同じく organizers 行を参照する */
    const monthlyPublished = await getMonthlyPublishedCount(supabase, organizerId);
    const founderActive = !!(
      organizer.founder30_end_at && new Date(organizer.founder30_end_at) >= new Date()
    );
    const isPaid = isPaidOrganizerWithPlanState(organizer, planState);
    const publishLimit = isPaid
      ? null
      : founderActive
        ? FREE_PLAN_NORMAL_SLOTS + FOUNDER_BONUS_SLOTS // 4
        : FREE_PLAN_NORMAL_SLOTS; // 1

    const planTier = getOrganizerPlanTierWithPlanState(organizer, planState);
    // TEAM は GAME の機能をすべて含むので planTier は "game"。プランの表示だけ TEAM にする
    const isTeam = isTeamPlanWithPlanState(organizer, planState);

    return NextResponse.json({
      planTier,
      isTeam,
      stripeConnectConfigured: isStripeServerConfigured(),
      posTapConfigured: Boolean(getStripeTerminalLocationId()),
      organizer: {
        id: organizer.id,
        plan: organizer.plan,
        earlybird_eligible: organizer.earlybird_eligible,
        full_feature_trial_end_at: organizer.full_feature_trial_end_at,
        founder30_granted_at: organizer.founder30_granted_at,
        founder30_end_at: organizer.founder30_end_at,
        subscription_status: organizer.subscription_status,
        subscription_provider: organizer.subscription_provider ?? null,
        stripe_status: planState?.stripe_status ?? organizer.stripe_status ?? null,
        current_period_end: organizer.current_period_end,
        manual_grant_active:
          planState?.manual_grant_active ?? organizer.manual_grant_active ?? false,
        manual_grant_plan: planState?.manual_grant_plan ?? organizer.manual_grant_plan ?? null,
        manual_grant_expires_at:
          planState?.manual_grant_expires_at ?? organizer.manual_grant_expires_at,
        stripe_account_charges_enabled: organizer.stripe_account_charges_enabled,
        stripe_account_details_submitted: organizer.stripe_account_details_submitted ?? false,
        /** Stripe のアカウントを作った（受取設定を途中まで進めた）か。ID そのものは渡さない */
        stripe_account_started: Boolean(organizer.stripe_account_id),
      },
      monthlyPublished,
      publishLimit,
    });
  } catch (error) {
    console.error("[api/organizer/billing] unexpected error", error);
    return NextResponse.json(
      { error: "課金情報の取得中に予期しないエラーが発生しました" },
      { status: 500 }
    );
  }
}
