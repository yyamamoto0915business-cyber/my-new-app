-- MachiGlyph: お店・キッチンカーのクーポン（受け取る → お店で使う）
-- ゲームのクリア特典とは別。お店が毎日の営業で配るもの。1人1枚・1回だけ使える。
-- 読み書きはサーバー（service role）からだけ行う。表は RLS を有効にし、ポリシーは作らない（直接は読めない）。

CREATE TABLE IF NOT EXISTS public.store_coupons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,

  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 40),
  detail TEXT CHECK (detail IS NULL OR char_length(detail) <= 200),
  conditions TEXT CHECK (conditions IS NULL OR char_length(conditions) <= 120),

  -- 使える期間（JST の日付。空なら期限なし）
  starts_on DATE,
  ends_on DATE,

  -- 先着の枚数（空なら制限なし）
  total_limit INTEGER CHECK (total_limit IS NULL OR total_limit BETWEEN 1 AND 100000),

  -- self：お客さんが自分で「使う」を押せる（店員がいないお店向け）／ staff：お店がコードを確かめて使用済みにする
  redeem_mode TEXT NOT NULL DEFAULT 'self' CHECK (redeem_mode IN ('self', 'staff')),

  status TEXT NOT NULL DEFAULT 'public' CHECK (status IN ('public', 'hidden')),
  sort_order INTEGER NOT NULL DEFAULT 0,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_store_coupons_store_id ON public.store_coupons (store_id, sort_order);

CREATE TABLE IF NOT EXISTS public.store_coupon_claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id UUID NOT NULL REFERENCES public.store_coupons(id) ON DELETE CASCADE,
  profile_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  -- お店で見せる短いコード（クーポンの中で重ならない）
  code TEXT NOT NULL,
  -- 受け取ったときの名前（お店の一覧に出す）
  nickname TEXT NOT NULL DEFAULT '',
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  used_at TIMESTAMPTZ,
  used_by TEXT CHECK (used_by IS NULL OR used_by IN ('self', 'staff')),
  UNIQUE (coupon_id, profile_id),
  UNIQUE (coupon_id, code)
);

CREATE INDEX IF NOT EXISTS idx_store_coupon_claims_profile ON public.store_coupon_claims (profile_id);

ALTER TABLE public.store_coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_coupon_claims ENABLE ROW LEVEL SECURITY;
