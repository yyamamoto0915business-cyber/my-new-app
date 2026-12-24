-- お店のページの「予約・申し込み」ボタンと LINE ボタンが押された回数を、日ごとに数える。
-- 代わりに掲載したアフィリエイトのページ（いち瑠など）で、どのページから申し込みに進んだかを見るため。
-- 1回ずつの行は残さず、日ごとの合計だけを持つ（だれが押したかは残さない）。00130（閲覧数）と同じ形。

CREATE TABLE IF NOT EXISTS public.store_link_click_daily (
  store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  link TEXT NOT NULL CHECK (link IN ('booking', 'line')),
  organizer_id UUID NOT NULL REFERENCES public.organizers(id) ON DELETE CASCADE,
  -- 日本時間の日付
  day DATE NOT NULL,
  clicks INTEGER NOT NULL DEFAULT 0 CHECK (clicks >= 0),
  PRIMARY KEY (store_id, link, day)
);

CREATE INDEX IF NOT EXISTS idx_store_link_click_daily_org_day ON public.store_link_click_daily (organizer_id, day);
CREATE INDEX IF NOT EXISTS idx_store_link_click_daily_day ON public.store_link_click_daily (day);

ALTER TABLE public.store_link_click_daily ENABLE ROW LEVEL SECURITY;

-- 主催者（チームのメンバーも）は自分のお店の数だけ読める。書くのは下の関数だけ
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'store_link_click_daily' AND policyname = 'store_link_click_daily_select_own'
  ) THEN
    CREATE POLICY "store_link_click_daily_select_own"
      ON public.store_link_click_daily FOR SELECT TO authenticated
      USING (organizer_id IN (SELECT public.my_organizer_ids('staff')));
  END IF;
END $$;

-- ボタンが押されたときに1つ足す。アプリのサーバー（/api/clicks、service_role）だけが呼ぶ。
-- 公開中でないお店や、そのリンクがないお店では何もしない。
CREATE OR REPLACE FUNCTION public.record_store_link_click(p_store_id UUID, p_link TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org UUID;
  v_day DATE := (NOW() AT TIME ZONE 'Asia/Tokyo')::date;
BEGIN
  IF p_link NOT IN ('booking', 'line') THEN
    RETURN;
  END IF;
  SELECT organizer_id INTO v_org FROM public.stores
  WHERE id = p_store_id
    AND status = 'public'
    AND (
      (p_link = 'booking' AND COALESCE(btrim(booking_url), '') <> '')
      OR (p_link = 'line' AND COALESCE(btrim(line_url), '') <> '')
    );
  IF v_org IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO public.store_link_click_daily (store_id, link, organizer_id, day, clicks)
  VALUES (p_store_id, p_link, v_org, v_day, 1)
  ON CONFLICT (store_id, link, day) DO UPDATE SET clicks = public.store_link_click_daily.clicks + 1;
END;
$$;

-- Supabase は public の関数を anon・authenticated にも渡すので、両方から外す（00130 と同じ）
REVOKE ALL ON FUNCTION public.record_store_link_click(UUID, TEXT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.record_store_link_click(UUID, TEXT) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_store_link_click(UUID, TEXT) TO service_role;
