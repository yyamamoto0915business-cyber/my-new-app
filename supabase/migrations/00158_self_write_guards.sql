-- =============================================================================
-- 本人が直接書けてしまう状態・項目をふさぐ（2026-12-19 の点検）
-- service_role（サーバー）と、主催者がほかの人の行を変えるときはそのまま通す。
-- =============================================================================

-- A. 募集の応募: 本人は「応募中」でしか作れず、状態・受付の時刻・主催者のメモを変えられない
--    （これまでは本人が自分の応募を accepted にでき、承認なしで出店者・スタッフになれた）
CREATE OR REPLACE FUNCTION public.guard_recruitment_applications_self()
RETURNS TRIGGER AS $$
BEGIN
  IF auth.role() IS DISTINCT FROM 'authenticated' AND auth.role() IS DISTINCT FROM 'anon' THEN
    RETURN NEW;
  END IF;
  -- 募集の主催者（メンバー）が変えるときは通す
  IF EXISTS (
    SELECT 1 FROM public.recruitments r
    WHERE r.id = NEW.recruitment_id
      AND r.organizer_id IN (SELECT public.my_organizer_ids('staff'))
  ) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.status NOT IN ('applied', 'pending')
      OR NEW.checked_in_at IS NOT NULL
      OR NEW.organizer_memo IS NOT NULL THEN
      RAISE EXCEPTION 'recruitment_applications: applicants can only apply';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status
    OR NEW.checked_in_at IS DISTINCT FROM OLD.checked_in_at
    OR NEW.organizer_memo IS DISTINCT FROM OLD.organizer_memo
    OR NEW.recruitment_id IS DISTINCT FROM OLD.recruitment_id
    OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'recruitment_applications: applicants cannot change the status';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS guard_recruitment_applications_self ON public.recruitment_applications;
CREATE TRIGGER guard_recruitment_applications_self
  BEFORE INSERT OR UPDATE ON public.recruitment_applications
  FOR EACH ROW EXECUTE FUNCTION public.guard_recruitment_applications_self();

-- B. フォロー: 非公開の人を、承認なしで「承認済み」としてフォローできないように
CREATE OR REPLACE FUNCTION public.guard_user_follows_private()
RETURNS TRIGGER AS $$
BEGIN
  IF auth.role() IS DISTINCT FROM 'authenticated' AND auth.role() IS DISTINCT FROM 'anon' THEN
    RETURN NEW;
  END IF;
  IF NEW.follower_id = auth.uid()
    AND NEW.status = 'accepted'
    AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'accepted')
    AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = NEW.followee_id AND COALESCE(p.is_private, false))
  THEN
    NEW.status := 'pending';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS guard_user_follows_private ON public.user_follows;
CREATE TRIGGER guard_user_follows_private
  BEFORE INSERT OR UPDATE ON public.user_follows
  FOR EACH ROW EXECUTE FUNCTION public.guard_user_follows_private();

-- C. 主催者ページの「注目」の印は運営だけが付けられる
CREATE OR REPLACE FUNCTION public.guard_organizer_profiles_featured()
RETURNS TRIGGER AS $$
BEGIN
  IF auth.role() IS DISTINCT FROM 'authenticated' AND auth.role() IS DISTINCT FROM 'anon' THEN
    RETURN NEW;
  END IF;
  IF public.is_developer_admin(auth.uid()) THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF COALESCE(NEW.is_featured, false) OR NEW.featured_rank IS NOT NULL THEN
      RAISE EXCEPTION 'organizer_profiles: featured is set by admins only';
    END IF;
  ELSIF NEW.is_featured IS DISTINCT FROM OLD.is_featured
    OR NEW.featured_rank IS DISTINCT FROM OLD.featured_rank THEN
    RAISE EXCEPTION 'organizer_profiles: featured is set by admins only';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS guard_organizer_profiles_featured ON public.organizer_profiles;
CREATE TRIGGER guard_organizer_profiles_featured
  BEFORE INSERT OR UPDATE ON public.organizer_profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_organizer_profiles_featured();

-- D. アプリから本人が書いていない表は、本人の書きこみを外す
--    （払っていない協賛チケット・応援の金額・リクエストの集まった金額を作れた）
DROP POLICY IF EXISTS "sponsor_ticket_purchases_insert_own" ON public.sponsor_ticket_purchases;
DROP POLICY IF EXISTS "event_request_supports_insert_own" ON public.event_request_supports;
DROP POLICY IF EXISTS "event_requests_update_own" ON public.event_requests;
