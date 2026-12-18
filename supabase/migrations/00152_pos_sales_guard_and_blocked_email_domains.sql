-- =============================================================================
-- A. レジのカード払い（online / tap）の記録を、本人が直接「支払い済み」にできないようにする
--
-- 2026-12-18 に本番で、存在しない支払い番号（pi_i4909notreal0001）を入れて
-- スマホ払いの会計を status='paid' にする試しが見つかった。
-- 正しく支払い済みにするのは Stripe の通知（webhook）と、Stripe に確かめたうえでの処理だけで、
-- どちらも service_role で書く。現金（cash）はこれまでどおり本人が書ける。
-- =============================================================================
CREATE OR REPLACE FUNCTION public.guard_pos_sales_card_payments()
RETURNS TRIGGER AS $$
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.payment_method <> 'cash' AND (
      NEW.status IS DISTINCT FROM 'pending'
      OR NEW.paid_at IS NOT NULL
      OR NEW.stripe_payment_intent_id IS NOT NULL
      OR NEW.stripe_checkout_session_id IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'pos_sales: card payments start as pending (set by the server only)';
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.payment_method <> 'cash' OR NEW.payment_method <> 'cash' THEN
    IF NEW.payment_method IS DISTINCT FROM OLD.payment_method
      OR (NEW.status = 'paid' AND OLD.status IS DISTINCT FROM 'paid')
      OR NEW.paid_at IS DISTINCT FROM OLD.paid_at
      OR NEW.total_yen IS DISTINCT FROM OLD.total_yen
      OR NEW.platform_fee_yen IS DISTINCT FROM OLD.platform_fee_yen
      OR NEW.organizer_net_yen IS DISTINCT FROM OLD.organizer_net_yen
      -- Stripe の番号は、空のところへ一度だけ入れられる（会計を作った直後に付ける）
      OR (OLD.stripe_payment_intent_id IS NOT NULL
          AND NEW.stripe_payment_intent_id IS DISTINCT FROM OLD.stripe_payment_intent_id)
      OR (OLD.stripe_checkout_session_id IS NOT NULL
          AND NEW.stripe_checkout_session_id IS DISTINCT FROM OLD.stripe_checkout_session_id)
    THEN
      RAISE EXCEPTION 'pos_sales: card payment records cannot be changed by the client';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS guard_pos_sales_card_payments ON public.pos_sales;
CREATE TRIGGER guard_pos_sales_card_payments
  BEFORE INSERT OR UPDATE ON public.pos_sales
  FOR EACH ROW EXECUTE FUNCTION public.guard_pos_sales_card_payments();

-- =============================================================================
-- B. 使い捨てメールの登録を止める（Supabase に直接登録されても止まるよう、auth.users で見る）
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.blocked_email_domains (
  domain TEXT PRIMARY KEY,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.blocked_email_domains ENABLE ROW LEVEL SECURITY;
-- 方針（policy）は作らない＝ブラウザ・アプリからは読めも書けもしない

INSERT INTO public.blocked_email_domains (domain, reason)
VALUES ('euploading.com', '2026-12-18 本番で穴を試す登録に使われた使い捨てメール')
ON CONFLICT (domain) DO NOTHING;

CREATE OR REPLACE FUNCTION public.block_disposable_email_signup()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.email IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.blocked_email_domains b
    WHERE lower(split_part(NEW.email, '@', 2)) = b.domain
       OR lower(split_part(NEW.email, '@', 2)) LIKE '%.' || b.domain
  ) THEN
    RAISE EXCEPTION 'このメールアドレスでは登録できません';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS block_disposable_email_signup ON auth.users;
CREATE TRIGGER block_disposable_email_signup
  BEFORE INSERT OR UPDATE OF email ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.block_disposable_email_signup();
