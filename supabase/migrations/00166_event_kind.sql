-- イベントの種類（お祭り・マルシェ・フリマなど）。作る画面のいちばん上で選び、ホームのイベントのタブで絞りこむ。
-- 選んでいない古いイベントは、題名・紹介文の言葉から推し量る（lib/events/kinds.ts）。
ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS kind TEXT CHECK (kind IN ('festival','marche','flea','live','class','sports','other'));
