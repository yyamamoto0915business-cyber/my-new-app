-- =============================================================================
-- だれでも呼べた危ない関数をふさぐ（2026-12-19、本番で穴を試す登録が続いていたため点検して見つけた）
--
-- 1. set_developer_admin_by_email: 何も確かめずに、渡したメールの人を運営の管理者にしていた。
--    ログインした人ならだれでも呼べた → サーバー（service_role）だけにする
-- 2. grant_organizer_plan / grant_organizer_plan_unlimited / revoke_manual_grant:
--    管理者かどうかを、呼ぶ人が渡す p_admin_user_id で見ていた（管理者の ID を入れれば通った）
--    → サーバー以外から呼ばれたときは、呼んだ本人（auth.uid()）で確かめる
-- 3. award_stamp_rally_badge: 他人にバッジを付けられた → サーバー以外は自分にだけ
-- 4. maybe_grant_founder30 / create_or_get_conversation_for_user: サーバーからしか呼んでいない
--    → サーバーだけにする
-- =============================================================================
REVOKE ALL ON FUNCTION public.set_developer_admin_by_email(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_developer_admin_by_email(text) TO service_role;

REVOKE ALL ON FUNCTION public.maybe_grant_founder30(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.maybe_grant_founder30(uuid) TO service_role;

REVOKE ALL ON FUNCTION public.create_or_get_conversation_for_user(uuid, uuid, text, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_or_get_conversation_for_user(uuid, uuid, text, uuid, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.award_stamp_rally_badge(p_player_id uuid, p_user_id uuid, p_label text, p_image text DEFAULT ''::text)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_awarded timestamptz;
  v_game uuid;
  v_label text;
  v_image text;
BEGIN
  -- サーバー以外からは、自分にしかバッジを付けられない
  IF auth.role() IS DISTINCT FROM 'service_role' AND p_user_id IS NOT NULL AND p_user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'not allowed';
  END IF;
  IF p_user_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT game_id, badge_awarded_at
    INTO v_game, v_awarded
  FROM public.organizer_game_players
  WHERE id = p_player_id
  FOR UPDATE;

  IF v_game IS NULL THEN
    RETURN NULL;
  END IF;
  IF v_awarded IS NOT NULL THEN
    RETURN v_awarded;
  END IF;

  v_label := left(btrim(coalesce(p_label, '')), 40);
  IF v_label = '' THEN
    v_label := 'バッジ';
  END IF;
  v_image := left(btrim(coalesce(p_image, '')), 500);

  INSERT INTO public.user_badges (user_id, game_id, label, image_url)
  VALUES (p_user_id, v_game, v_label, v_image)
  ON CONFLICT (user_id, game_id) DO UPDATE
    SET image_url = CASE
      WHEN public.user_badges.image_url = '' THEN EXCLUDED.image_url
      ELSE public.user_badges.image_url
    END;

  UPDATE public.organizer_game_players
    SET badge_awarded_at = now(),
        badge_user_id = p_user_id
    WHERE id = p_player_id
  RETURNING badge_awarded_at INTO v_awarded;

  RETURN v_awarded;
END;
$function$;

CREATE OR REPLACE FUNCTION public.grant_organizer_plan(p_target_organizer_id uuid, p_grant_days integer, p_reason text DEFAULT NULL::text, p_admin_user_id uuid DEFAULT NULL::uuid, p_plan text DEFAULT 'organizer'::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_before JSONB;
  v_after JSONB;
  v_admin_id UUID;
BEGIN
  v_admin_id := CASE WHEN auth.role() = 'service_role' THEN COALESCE(p_admin_user_id, auth.uid()) ELSE auth.uid() END;
  IF NOT public.is_developer_admin(v_admin_id) THEN
    RAISE EXCEPTION 'Permission denied: developer_admin required';
  END IF;
  IF p_plan NOT IN ('organizer', 'game', 'team') THEN
    RAISE EXCEPTION 'Invalid plan: %', p_plan;
  END IF;

  SELECT to_jsonb(ops.*) INTO v_before
  FROM public.organizer_plan_state ops
  WHERE organizer_id = p_target_organizer_id;

  INSERT INTO public.organizer_plan_state (
    organizer_id,
    current_plan,
    billing_source,
    manual_grant_active,
    manual_grant_plan,
    manual_grant_expires_at,
    grant_reason,
    updated_by_admin
  )
  VALUES (
    p_target_organizer_id,
    p_plan,
    'manual',
    true,
    p_plan,
    NOW() + (p_grant_days || ' days')::INTERVAL,
    p_reason,
    v_admin_id
  )
  ON CONFLICT (organizer_id) DO UPDATE SET
    current_plan = p_plan,
    billing_source = 'manual',
    manual_grant_active = true,
    manual_grant_plan = p_plan,
    manual_grant_expires_at = NOW() + (p_grant_days || ' days')::INTERVAL,
    grant_reason = p_reason,
    updated_by_admin = v_admin_id,
    updated_at = NOW();

  SELECT to_jsonb(ops.*) INTO v_after
  FROM public.organizer_plan_state ops
  WHERE organizer_id = p_target_organizer_id;

  INSERT INTO public.admin_logs (
    admin_user_id,
    target_organizer_id,
    action_type,
    reason,
    before_value,
    after_value,
    metadata
  )
  VALUES (
    v_admin_id,
    p_target_organizer_id,
    'grant_' || p_grant_days || '_days',
    p_reason,
    v_before,
    v_after,
    jsonb_build_object('grant_days', p_grant_days, 'plan', p_plan)
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.grant_organizer_plan_unlimited(p_target_organizer_id uuid, p_reason text DEFAULT NULL::text, p_admin_user_id uuid DEFAULT NULL::uuid, p_plan text DEFAULT 'organizer'::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_before JSONB;
  v_after JSONB;
  v_admin_id UUID;
BEGIN
  v_admin_id := CASE WHEN auth.role() = 'service_role' THEN COALESCE(p_admin_user_id, auth.uid()) ELSE auth.uid() END;
  IF NOT public.is_developer_admin(v_admin_id) THEN
    RAISE EXCEPTION 'Permission denied: developer_admin required';
  END IF;
  IF p_plan NOT IN ('organizer', 'game', 'team') THEN
    RAISE EXCEPTION 'Invalid plan: %', p_plan;
  END IF;

  SELECT to_jsonb(ops.*) INTO v_before
  FROM public.organizer_plan_state ops
  WHERE organizer_id = p_target_organizer_id;

  INSERT INTO public.organizer_plan_state (
    organizer_id,
    current_plan,
    billing_source,
    manual_grant_active,
    manual_grant_plan,
    manual_grant_expires_at,
    grant_reason,
    updated_by_admin
  )
  VALUES (
    p_target_organizer_id,
    p_plan,
    'manual',
    true,
    p_plan,
    NULL,
    p_reason,
    v_admin_id
  )
  ON CONFLICT (organizer_id) DO UPDATE SET
    current_plan = p_plan,
    billing_source = 'manual',
    manual_grant_active = true,
    manual_grant_plan = p_plan,
    manual_grant_expires_at = NULL,
    grant_reason = p_reason,
    updated_by_admin = v_admin_id,
    updated_at = NOW();

  SELECT to_jsonb(ops.*) INTO v_after
  FROM public.organizer_plan_state ops
  WHERE organizer_id = p_target_organizer_id;

  INSERT INTO public.admin_logs (
    admin_user_id,
    target_organizer_id,
    action_type,
    reason,
    before_value,
    after_value,
    metadata
  )
  VALUES (
    v_admin_id,
    p_target_organizer_id,
    'grant_unlimited',
    p_reason,
    v_before,
    v_after,
    jsonb_build_object('plan', p_plan)
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.revoke_manual_grant(p_target_organizer_id uuid, p_reason text DEFAULT NULL::text, p_admin_user_id uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_before JSONB;
  v_after JSONB;
  v_admin_id UUID;
  v_stripe_status TEXT;
  v_current_plan TEXT;
BEGIN
  v_admin_id := CASE WHEN auth.role() = 'service_role' THEN COALESCE(p_admin_user_id, auth.uid()) ELSE auth.uid() END;
  IF NOT public.is_developer_admin(v_admin_id) THEN
    RAISE EXCEPTION 'Permission denied: developer_admin required';
  END IF;

  SELECT to_jsonb(ops.*) INTO v_before
  FROM public.organizer_plan_state ops
  WHERE organizer_id = p_target_organizer_id;

  SELECT stripe_status INTO v_stripe_status
  FROM public.organizer_plan_state
  WHERE organizer_id = p_target_organizer_id;

  v_current_plan := CASE
    WHEN v_stripe_status IN ('active', 'trialing', 'past_due') THEN 'organizer'
    ELSE 'free'
  END;

  INSERT INTO public.organizer_plan_state (
    organizer_id,
    current_plan,
    billing_source,
    manual_grant_active,
    manual_grant_plan,
    manual_grant_expires_at,
    grant_reason,
    updated_by_admin
  )
  VALUES (
    p_target_organizer_id,
    v_current_plan,
    CASE WHEN v_current_plan = 'organizer' THEN 'stripe' ELSE 'free' END,
    false,
    NULL,
    NULL,
    p_reason,
    v_admin_id
  )
  ON CONFLICT (organizer_id) DO UPDATE SET
    manual_grant_active = false,
    manual_grant_plan = NULL,
    manual_grant_expires_at = NULL,
    grant_reason = p_reason,
    current_plan = v_current_plan,
    billing_source = CASE WHEN v_current_plan = 'organizer' THEN 'stripe' ELSE 'free' END,
    updated_by_admin = v_admin_id,
    updated_at = NOW();

  SELECT to_jsonb(ops.*) INTO v_after
  FROM public.organizer_plan_state ops
  WHERE organizer_id = p_target_organizer_id;

  INSERT INTO public.admin_logs (
    admin_user_id,
    target_organizer_id,
    action_type,
    reason,
    before_value,
    after_value
  )
  VALUES (
    v_admin_id,
    p_target_organizer_id,
    'revoke_manual_grant',
    p_reason,
    v_before,
    v_after
  );
END;
$function$;
