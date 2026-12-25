-- お店のページに出す、提携先（アフィリエイト）が使ってよいとしている写真。
-- じゃらん 遊び・体験予約（バリューコマース）の MyLink は「画像の使用：可／画像の保存先：広告主側／サイズ変更：可」。
-- 写真は保存せず、じゃらんの画像サーバー（cdn.activityboard.jp）の URL のまま出す。持つのは URL だけ。
-- 人の写った写真（モデル画像）は使わない（じゃらんの禁止事項）。

CREATE TABLE IF NOT EXISTS public.store_partner_photos (
  store_id UUID PRIMARY KEY REFERENCES public.stores(id) ON DELETE CASCADE,
  source TEXT NOT NULL DEFAULT 'jalan' CHECK (source IN ('jalan')),
  -- 出す順番どおり。1枚目が表紙になる
  urls TEXT[] NOT NULL DEFAULT '{}' CHECK (
    cardinality(urls) <= 10
    AND array_to_string(urls, ' ') ~ '^(https://cdn\.activityboard\.jp/[A-Za-z0-9]{1,40}/pictures/[A-Za-z0-9]{1,40}/[A-Za-z0-9]{1,40}\.jpg( |$))*$'
  ),
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 読み書きはアプリのサーバー（service_role）だけ。ポリシーは作らない
ALTER TABLE public.store_partner_photos ENABLE ROW LEVEL SECURITY;
