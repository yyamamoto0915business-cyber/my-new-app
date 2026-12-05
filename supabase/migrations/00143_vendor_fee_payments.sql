-- MachiGlyph: 出店者募集の出店料を、アプリ（Stripe）で受け取る
-- 承認したお店にだけ支払いを頼む。お金は主催者の口座（Stripe Connect）へ。手数料は 5%（主催者の受け取りから引く）。

-- 募集：出店料をアプリで受け取るか・中止のときの返金の決まり
ALTER TABLE public.recruitments
  ADD COLUMN IF NOT EXISTS fee_online BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS refund_policy TEXT
    CHECK (refund_policy IS NULL OR refund_policy IN ('full', 'none', 'custom')),
  ADD COLUMN IF NOT EXISTS refund_note TEXT
    CHECK (refund_note IS NULL OR char_length(refund_note) <= 200);

-- 支払いの記録（Stripe の通知を受けて、管理用の接続だけが書く）
CREATE TABLE IF NOT EXISTS public.recruitment_fee_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recruitment_id UUID NOT NULL REFERENCES public.recruitments(id) ON DELETE CASCADE,
  application_id UUID NOT NULL REFERENCES public.recruitment_applications(id) ON DELETE CASCADE,
  organizer_id UUID NOT NULL REFERENCES public.organizers(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL CHECK (amount >= 0),
  platform_fee INTEGER NOT NULL DEFAULT 0 CHECK (platform_fee >= 0),
  status TEXT NOT NULL DEFAULT 'paid' CHECK (status IN ('paid', 'refunded')),
  stripe_checkout_session_id TEXT NOT NULL UNIQUE,
  stripe_payment_intent_id TEXT,
  paid_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  refunded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS recruitment_fee_payments_recruitment_idx
  ON public.recruitment_fee_payments (recruitment_id);
CREATE INDEX IF NOT EXISTS recruitment_fee_payments_application_idx
  ON public.recruitment_fee_payments (application_id);
CREATE INDEX IF NOT EXISTS recruitment_fee_payments_pi_idx
  ON public.recruitment_fee_payments (stripe_payment_intent_id);

ALTER TABLE public.recruitment_fee_payments ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  -- 払った本人と、主催者（チームのメンバーはスタッフ以上）が読める。書くのは管理用の接続だけ
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'recruitment_fee_payments' AND policyname = 'recruitment_fee_payments_select') THEN
    CREATE POLICY "recruitment_fee_payments_select" ON public.recruitment_fee_payments FOR SELECT TO authenticated
      USING (user_id = auth.uid() OR organizer_id IN (SELECT public.my_organizer_ids('staff')));
  END IF;
END $$;

REVOKE INSERT, UPDATE, DELETE ON public.recruitment_fee_payments FROM authenticated, anon;
GRANT SELECT ON public.recruitment_fee_payments TO authenticated;

NOTIFY pgrst, 'reload schema';
