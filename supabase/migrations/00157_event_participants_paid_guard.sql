-- オンラインで事前に払う有料イベント（price > 0・payment_method = 'online'）は、
-- 本人が自分の参加を「確定・受付済み・参加済み」にするには、支払い済みの注文（event_orders）が要る。
-- これまでは本人が event_participants に status='confirmed' で直接書けて、払わずに参加パスを持てた。
-- 主催者がほかの人の参加を変えるとき・service_role（Stripe の通知）はそのまま通す。
-- SECURITY DEFINER でも current_user は関数の持ち主になるので、呼んだ人の役割は session の role で見る
CREATE OR REPLACE FUNCTION public.guard_event_participants_paid()
RETURNS TRIGGER AS $$
DECLARE
  v_price INT;
  v_method TEXT;
BEGIN
  IF auth.role() IS DISTINCT FROM 'authenticated' AND auth.role() IS DISTINCT FROM 'anon' THEN
    RETURN NEW;
  END IF;
  IF NEW.user_id IS DISTINCT FROM auth.uid() THEN
    RETURN NEW;
  END IF;
  IF NEW.status NOT IN ('confirmed', 'checked_in', 'completed') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status IN ('confirmed', 'checked_in', 'completed') THEN
    RETURN NEW;
  END IF;

  SELECT price, payment_method INTO v_price, v_method FROM public.events WHERE id = NEW.event_id;
  IF COALESCE(v_price, 0) > 0 AND v_method = 'online' AND NOT EXISTS (
    SELECT 1 FROM public.event_orders o
    WHERE o.event_id = NEW.event_id AND o.user_id = NEW.user_id AND o.status = 'paid'
  ) THEN
    RAISE EXCEPTION 'event_participants: payment required for this event';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS guard_event_participants_paid ON public.event_participants;
CREATE TRIGGER guard_event_participants_paid
  BEFORE INSERT OR UPDATE ON public.event_participants
  FOR EACH ROW EXECUTE FUNCTION public.guard_event_participants_paid();
