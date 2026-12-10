-- 主催者としての投稿（みんなの投稿）
-- 「団体として」出した投稿には organizer_id を入れる。空なら今までどおり個人の投稿。
-- author_id（実際に書いた人）は今までどおり残す（TEAM のメンバーが団体として投稿したときも、誰が書いたかが残る）。
-- 追加するだけで、今ある投稿・今のアプリの動きは変わらない（organizer_id が空＝個人の投稿）。

ALTER TABLE public.community_posts
  ADD COLUMN IF NOT EXISTS organizer_id UUID REFERENCES public.organizers(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_community_posts_organizer_created
  ON public.community_posts (organizer_id, created_at DESC)
  WHERE organizer_id IS NOT NULL;

-- 作るルール：個人の投稿は今までどおり。団体の投稿は、その団体の編集者以上だけ（00131 の my_organizer_ids を使う）
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'community_posts' AND policyname = 'community_posts_insert_auth'
  ) THEN
    DROP POLICY "community_posts_insert_auth" ON public.community_posts;
  END IF;
  CREATE POLICY "community_posts_insert_auth"
    ON public.community_posts FOR INSERT
    TO authenticated
    WITH CHECK (
      (author_id IS NULL OR author_id = auth.uid())
      AND (organizer_id IS NULL OR organizer_id IN (SELECT public.my_organizer_ids('editor')))
    );
END $$;
