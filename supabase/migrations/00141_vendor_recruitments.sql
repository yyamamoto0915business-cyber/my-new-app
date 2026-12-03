-- MachiGlyph: 出店者募集（マルシェ・キッチンカーなど）
-- 募集の種類に 'vendor' を足し、出店料と申し込みのしめきりを持てるようにする。
-- 応募・承認・メッセージ・当日の受付は、ボランティア募集と同じ仕組みを使う。

ALTER TABLE public.recruitments
  DROP CONSTRAINT IF EXISTS recruitments_type_check;
ALTER TABLE public.recruitments
  ADD CONSTRAINT recruitments_type_check
  CHECK (type IN ('volunteer', 'paid_spot', 'job', 'tech_volunteer', 'vendor'));

ALTER TABLE public.recruitments
  -- 出店料（円）。NULL＝書いていない、0＝無料
  ADD COLUMN IF NOT EXISTS fee_amount INTEGER CHECK (fee_amount IS NULL OR fee_amount >= 0),
  -- 払い方・何に対しての金額か（例：1区画あたり・当日現金払い）
  ADD COLUMN IF NOT EXISTS fee_note TEXT CHECK (fee_note IS NULL OR char_length(fee_note) <= 200),
  -- 申し込みのしめきり
  ADD COLUMN IF NOT EXISTS apply_deadline TIMESTAMPTZ;
