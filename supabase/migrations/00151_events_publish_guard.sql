-- =============================================================================
-- イベントの公開数の上限を、データベースでも確かめる。
--
-- 2026-12-18 に本番で、公開されている鍵から直接 events を書きかえて
--   ・無料プランの月の公開枠（1本、Founder30 は 4本）を超えて公開する
--   ・published_at を先月にさかのぼらせて、今月の数に入らないようにする
-- 試しが見つかった。上限は API（/api/events/[id]/publish・status）でしか見ていなかった。
--
-- 本人（authenticated / anon）からの書きこみだけを見る。service_role はそのまま通す。
-- 決まりは lib/billing.ts の canPublishEvent / getPublishLimit と同じにする。
-- =============================================================================
CREATE OR REPLACE FUNCTION public.guard_event_publish()
RETURNS TRIGGER AS $$
DECLARE
  v_becoming BOOLEAN;
  v_start TIMESTAMPTZ;
  v_end TIMESTAMPTZ;
  v_org RECORD;
  v_ps RECORD;
  v_limit INT;
  v_count INT;
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  -- published_at は「初めて公開した日時」。本人は直接入れたり変えたりできない
  IF TG_OP = 'INSERT' THEN
    NEW.published_at := NULL;
    v_becoming := NEW.status = 'published';
  ELSE
    IF NEW.published_at IS DISTINCT FROM OLD.published_at
      AND NOT (OLD.published_at IS NULL AND NEW.status = 'published') THEN
      RAISE EXCEPTION 'events.published_at cannot be changed by the client';
    END IF;
    v_becoming := NEW.status = 'published' AND OLD.status IS DISTINCT FROM 'published';
  END IF;

  IF NOT v_becoming THEN
    RETURN NEW;
  END IF;

  -- 初めての公開なら、公開日時はデータベースの時刻で決める
  IF TG_OP = 'INSERT' OR OLD.published_at IS NULL THEN
    NEW.published_at := now();
  END IF;

  -- 日本時間の今月
  v_start := date_trunc('month', now() AT TIME ZONE 'Asia/Tokyo') AT TIME ZONE 'Asia/Tokyo';
  v_end := v_start + INTERVAL '1 month';

  -- 今月すでに一度公開したイベントの再公開は、枠に数えない（API と同じ）
  IF TG_OP = 'UPDATE' AND OLD.published_at >= v_start AND OLD.published_at < v_end THEN
    RETURN NEW;
  END IF;

  SELECT subscription_status, manual_grant_active, manual_grant_expires_at, founder30_end_at
    INTO v_org
    FROM public.organizers
    WHERE id = NEW.organizer_id;

  -- 有料（Stripe の契約中・運営の付与）は上限なし
  IF FOUND AND (
    v_org.subscription_status IN ('active', 'trialing', 'past_due')
    OR (COALESCE(v_org.manual_grant_active, false)
        AND (v_org.manual_grant_expires_at IS NULL OR v_org.manual_grant_expires_at > now()))
  ) THEN
    RETURN NEW;
  END IF;

  SELECT stripe_status, manual_grant_active, manual_grant_expires_at
    INTO v_ps
    FROM public.organizer_plan_state
    WHERE organizer_id = NEW.organizer_id;

  IF FOUND AND (
    v_ps.stripe_status IN ('active', 'trialing', 'past_due')
    OR (COALESCE(v_ps.manual_grant_active, false)
        AND (v_ps.manual_grant_expires_at IS NULL OR v_ps.manual_grant_expires_at > now()))
  ) THEN
    RETURN NEW;
  END IF;

  v_limit := CASE
    WHEN v_org.founder30_end_at IS NOT NULL AND v_org.founder30_end_at >= now() THEN 4
    ELSE 1
  END;

  SELECT count(*) INTO v_count
    FROM public.events
    WHERE organizer_id = NEW.organizer_id
      AND id IS DISTINCT FROM NEW.id
      AND published_at >= v_start
      AND published_at < v_end;

  IF v_count >= v_limit THEN
    RAISE EXCEPTION 'PUBLISH_LIMIT_EXCEEDED: monthly publish limit (%) reached', v_limit;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

DROP TRIGGER IF EXISTS guard_event_publish ON public.events;
CREATE TRIGGER guard_event_publish
  BEFORE INSERT OR UPDATE ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.guard_event_publish();
