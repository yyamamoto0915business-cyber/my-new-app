-- 地域のお知らせ：前日の夕方に、同じ都道府県の人へ「明日の出店・イベント」をベルでまとめて知らせる（アプリ内だけ）

-- 利用者のホームの都道府県（ホームで選んだ地域をログイン中にサーバーへ写す）と、受け取るかどうか
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS home_prefecture TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS area_digest_enabled BOOLEAN NOT NULL DEFAULT TRUE;
CREATE INDEX IF NOT EXISTS idx_profiles_home_prefecture ON public.profiles (home_prefecture) WHERE home_prefecture IS NOT NULL;

-- 出店予定の都道府県（施設名を出せなくても、都道府県だけ選べばお知らせが届く）
ALTER TABLE public.store_schedules ADD COLUMN IF NOT EXISTS prefecture TEXT;

-- 同じ日の分を二重に送らないための記録（service_role だけが触る）
CREATE TABLE IF NOT EXISTS public.area_digest_sent (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  digest_date DATE NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, digest_date)
);
ALTER TABLE public.area_digest_sent ENABLE ROW LEVEL SECURITY;
