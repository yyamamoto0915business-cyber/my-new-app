import type { OrganizerPlanTier } from "@/lib/billing";

export type OrganizerBillingData = {
  /** いまのプラン（FREE / STANDARD / GAME） */
  planTier: OrganizerPlanTier;
  /** TEAM プランか（planTier は GAME と同じ "game"） */
  isTeam?: boolean;
  /** サーバーに STRIPE_SECRET_KEY があるか（Connect / Checkout API が動くか） */
  stripeConnectConfigured: boolean;
  /** Stripe Terminal の日本 Location が設定済みか（iPhoneカードタッチ） */
  posTapConfigured?: boolean;
  organizer: {
    plan: string;
    earlybird_eligible?: boolean;
    full_feature_trial_end_at?: string | null;
    founder30_granted_at?: string | null;
    founder30_end_at?: string | null;
    subscription_status?: string | null;
    /** 主催者プランをどこで払っているか（NULL は Stripe 時代の行） */
    subscription_provider?: "stripe" | "apple" | null;
    stripe_status?: string | null;
    current_period_end?: string | null;
    manual_grant_active?: boolean | null;
    manual_grant_plan?: string | null;
    manual_grant_expires_at?: string | null;
    stripe_account_charges_enabled?: boolean;
    stripe_account_details_submitted?: boolean;
    /** Stripe のアカウントを作った（受取設定を途中まで進めた）か */
    stripe_account_started?: boolean;
  };
  monthlyPublished: number;
  publishLimit: number | null;
};
