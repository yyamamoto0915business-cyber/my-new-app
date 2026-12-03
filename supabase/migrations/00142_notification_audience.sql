-- MachiGlyph: 通知を「利用者向け」と「主催者向け」に分ける
-- 主催者モードのベルには主催者向け、利用者モードのベルには利用者向けだけを出す（1つの箱をモードで絞りこむ）。

ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS audience TEXT NOT NULL DEFAULT 'user'
    CHECK (audience IN ('user', 'organizer'));

-- 前からある通知：主催者の画面へ移るものだけ主催者向けにする
UPDATE public.notifications SET audience = 'organizer'
WHERE audience = 'user' AND link LIKE '/organizer%';

CREATE INDEX IF NOT EXISTS notifications_user_audience_unread_idx
  ON public.notifications (user_id, audience) WHERE read_at IS NULL;

-- 主催者向け（または利用者向け）を指定して通知を作る。今までの create_notification_for_user は利用者向けのまま使える
CREATE OR REPLACE FUNCTION public.create_notification_with_audience(
  p_user_id UUID,
  p_type TEXT,
  p_title TEXT,
  p_body TEXT DEFAULT NULL,
  p_link TEXT DEFAULT NULL,
  p_audience TEXT DEFAULT 'user'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
BEGIN
  INSERT INTO public.notifications (user_id, type, title, body, link, audience)
  VALUES (p_user_id, p_type, p_title, p_body, p_link, COALESCE(p_audience, 'user'))
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_notification_with_audience(UUID, TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';
