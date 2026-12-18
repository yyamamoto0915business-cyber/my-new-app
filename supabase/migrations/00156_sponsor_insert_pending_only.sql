-- 協賛の購入・申し込みを、だれでも「支払い済み」や好きな状態で作れた・書きかえられたのをふさぐ。
-- 作れるのは「支払い待ち（pending）」だけ。支払い済みにするのはサーバー（service_role）だけ。
DROP POLICY IF EXISTS "sponsor_purchases_insert_all" ON public.sponsor_purchases;
DROP POLICY IF EXISTS "sponsor_purchases_update_all" ON public.sponsor_purchases;
CREATE POLICY "sponsor_purchases_insert_pending" ON public.sponsor_purchases
  FOR INSERT WITH CHECK (status = 'pending' AND stripe_session_id IS NULL);

DROP POLICY IF EXISTS "sponsor_applications_insert_all" ON public.sponsor_applications;
CREATE POLICY "sponsor_applications_insert_pending" ON public.sponsor_applications
  FOR INSERT WITH CHECK (status = 'pending');
