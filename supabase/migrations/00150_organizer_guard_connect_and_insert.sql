-- =============================================================================
-- 主催者の行を、本人（ブラウザ・アプリから直接）が書きかえられる範囲をしぼる。
--
-- 2026-12-18 に本番で見つかった穴:
--   1. 作るときに plan='trial' と好きな full_feature_trial_end_at を入れて、終わらないお試しにできた
--   2. stripe_account_id / stripe_account_charges_enabled / stripe_account_details_submitted を
--      だれも見張っておらず、他人の受取アカウントをつないだり「受け取りできる」にしたりできた
--
-- 正しい書きこみ（主催者登録・Stripe の受取設定・Webhook）は、サーバーから service_role で行う。
-- =============================================================================
CREATE OR REPLACE FUNCTION public.guard_organizer_billing_columns()
RETURNS TRIGGER AS $$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    -- 本人が直接作れるのは「無料・特典なし・受取設定なし」の行だけ
    IF NEW.plan IS DISTINCT FROM 'free'
      OR NEW.subscription_status IS NOT NULL
      OR NEW.stripe_subscription_id IS NOT NULL
      OR NEW.stripe_customer_id IS NOT NULL
      OR NEW.current_period_end IS NOT NULL
      OR COALESCE(NEW.manual_grant_active, false)
      OR NEW.manual_grant_plan IS NOT NULL
      OR NEW.manual_grant_expires_at IS NOT NULL
      OR COALESCE(NEW.earlybird_eligible, false)
      OR NEW.full_feature_trial_end_at IS NOT NULL
      OR NEW.founder30_granted_at IS NOT NULL
      OR NEW.founder30_end_at IS NOT NULL
      OR NEW.subscription_provider IS NOT NULL
      OR NEW.apple_original_transaction_id IS NOT NULL
      OR NEW.apple_product_id IS NOT NULL
      OR NEW.stripe_account_id IS NOT NULL
      OR COALESCE(NEW.stripe_account_charges_enabled, false)
      OR COALESCE(NEW.stripe_account_details_submitted, false)
    THEN
      RAISE EXCEPTION 'organizers billing columns cannot be set by the client';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.plan IS DISTINCT FROM OLD.plan
    OR NEW.subscription_status IS DISTINCT FROM OLD.subscription_status
    OR NEW.stripe_subscription_id IS DISTINCT FROM OLD.stripe_subscription_id
    OR NEW.stripe_customer_id IS DISTINCT FROM OLD.stripe_customer_id
    OR NEW.current_period_end IS DISTINCT FROM OLD.current_period_end
    OR NEW.manual_grant_active IS DISTINCT FROM OLD.manual_grant_active
    OR NEW.manual_grant_plan IS DISTINCT FROM OLD.manual_grant_plan
    OR NEW.manual_grant_expires_at IS DISTINCT FROM OLD.manual_grant_expires_at
    OR NEW.billing_source IS DISTINCT FROM OLD.billing_source
    OR NEW.earlybird_eligible IS DISTINCT FROM OLD.earlybird_eligible
    OR NEW.full_feature_trial_end_at IS DISTINCT FROM OLD.full_feature_trial_end_at
    OR NEW.founder30_granted_at IS DISTINCT FROM OLD.founder30_granted_at
    OR NEW.founder30_end_at IS DISTINCT FROM OLD.founder30_end_at
    OR NEW.subscription_provider IS DISTINCT FROM OLD.subscription_provider
    OR NEW.apple_original_transaction_id IS DISTINCT FROM OLD.apple_original_transaction_id
    OR NEW.apple_product_id IS DISTINCT FROM OLD.apple_product_id
    OR NEW.apple_environment IS DISTINCT FROM OLD.apple_environment
    OR NEW.apple_signed_at IS DISTINCT FROM OLD.apple_signed_at
    OR NEW.stripe_account_id IS DISTINCT FROM OLD.stripe_account_id
    OR NEW.stripe_account_charges_enabled IS DISTINCT FROM OLD.stripe_account_charges_enabled
    OR NEW.stripe_account_details_submitted IS DISTINCT FROM OLD.stripe_account_details_submitted
  THEN
    RAISE EXCEPTION 'organizers billing columns cannot be updated by the client';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
