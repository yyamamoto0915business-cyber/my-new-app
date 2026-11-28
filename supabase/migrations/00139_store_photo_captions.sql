-- お店・キッチンカーの写真ごとの一言（例：「会議室（最大10名・モニターあり）」）。
-- 写真の URL をキーにした { "<url>": "<一言>" } の形。
ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS photo_captions JSONB NOT NULL DEFAULT '{}'::jsonb;

NOTIFY pgrst, 'reload schema';
