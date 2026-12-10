-- 投稿のリポスト（2026-12-10）。他の人の投稿を自分のマイページにも載せる。
-- 見る・足す・消すは自分の分だけ。他の人のページに出すときは、サーバーが公開の決まり（非公開アカウント・ブロック・投稿の状態）を確かめてから出す。

CREATE TABLE IF NOT EXISTS public.community_post_reposts (
  post_id UUID NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (post_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_community_post_reposts_user
  ON public.community_post_reposts (user_id, created_at DESC);

ALTER TABLE public.community_post_reposts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "community_post_reposts_select_own" ON public.community_post_reposts;
CREATE POLICY "community_post_reposts_select_own" ON public.community_post_reposts
  FOR SELECT TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS "community_post_reposts_insert_own" ON public.community_post_reposts;
CREATE POLICY "community_post_reposts_insert_own" ON public.community_post_reposts
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "community_post_reposts_delete_own" ON public.community_post_reposts;
CREATE POLICY "community_post_reposts_delete_own" ON public.community_post_reposts
  FOR DELETE TO authenticated USING (user_id = auth.uid());

NOTIFY pgrst, 'reload schema';
