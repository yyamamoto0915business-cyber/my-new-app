-- お店の予約・申し込みのリンク（Google フォームなど）と公式 LINE
ALTER TABLE public.stores
  ADD COLUMN IF NOT EXISTS booking_url text,
  ADD COLUMN IF NOT EXISTS booking_label text,
  ADD COLUMN IF NOT EXISTS line_url text;
