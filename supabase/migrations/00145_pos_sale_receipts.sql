-- レジの会計ごとのデジタル領収書（お客様が QR で開く）。推測できない token でだけ見られる。
-- Tap to Pay on iPhone の決まり（承認でも拒否でも、お客様に領収書を渡せること）のため。
ALTER TABLE public.pos_sales
  ADD COLUMN IF NOT EXISTS receipt_token TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_pos_sales_receipt_token
  ON public.pos_sales (receipt_token)
  WHERE receipt_token IS NOT NULL;
