-- お店がホームのどのタブに出るか（作るときに選ぶ）。lib/stores/genres.ts と同じ値。
-- 入れていない古いお店は、ホームが名前や紹介文の言葉から推し量る。
ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS genre TEXT CHECK (genre IN ('craft', 'fruit', 'food', 'spot', 'outdoor', 'japan', 'shop')),
  ADD COLUMN IF NOT EXISTS genre_sub TEXT CHECK (genre_sub ~ '^[a-z_]{1,20}$');
