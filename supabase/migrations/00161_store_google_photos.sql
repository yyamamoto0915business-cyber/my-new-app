-- お店のページに Google マップの写真を出すための設定（運営が管理画面で選ぶ）。
-- Google の決まりで、写真そのものや写真の名前（photo name）は保存できない。
-- 保存してよい場所の ID（place_id）と、選んだ写真を見分けるための印（撮った人と大きさから作ったハッシュ）だけを持つ。
-- 写真はページを開くたびに Google から取ってくる（lib/stores/google-photos.ts）。

CREATE TABLE IF NOT EXISTS public.store_google_photos (
  store_id UUID PRIMARY KEY REFERENCES public.stores(id) ON DELETE CASCADE,
  place_id TEXT NOT NULL CHECK (length(place_id) BETWEEN 1 AND 300),
  -- 出す写真の印（並びがそのまま出す順番）
  picks TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(picks) <= 10),
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 読み書きはアプリのサーバー（service_role）だけ。ポリシーは作らない
ALTER TABLE public.store_google_photos ENABLE ROW LEVEL SECURITY;
