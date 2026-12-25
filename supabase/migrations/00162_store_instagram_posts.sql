-- お店のページに埋めこむ、お店自身のインスタの投稿（運営が管理画面で選ぶ）。
-- 写真は保存せず、インスタ公式の埋めこみ（embed.js）で投稿そのものを表示する。持つのは投稿のリンクだけ。

CREATE TABLE IF NOT EXISTS public.store_instagram_posts (
  store_id UUID PRIMARY KEY REFERENCES public.stores(id) ON DELETE CASCADE,
  -- https://www.instagram.com/p/xxxx/ か /reel/xxxx/ の形だけ（並びがそのまま出す順番）
  urls TEXT[] NOT NULL DEFAULT '{}' CHECK (
    cardinality(urls) <= 6
    AND array_to_string(urls, ' ') ~ '^(https://www\.instagram\.com/(p|reel)/[A-Za-z0-9_-]{5,40}/( |$))*$'
  ),
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 読み書きはアプリのサーバー（service_role）だけ。ポリシーは作らない
ALTER TABLE public.store_instagram_posts ENABLE ROW LEVEL SECURITY;
