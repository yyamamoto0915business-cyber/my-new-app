-- お店のページの「体験のプラン」。じゃらん 遊び・体験予約のプランの名前・料金・時間と、そのプランへのリンク（バリューコマース経由）。
-- 予約と支払いはじゃらんで行う。ここで持つのは並べるための文字とリンクだけ。じゃらんの道具（scripts/jalan-listing）で取り直す。
-- リンクの形は lib/stores/booking-plans.ts でも確かめる（行き先がじゃらんのプランのものだけ出す）。

CREATE TABLE IF NOT EXISTS public.store_booking_plans (
  store_id UUID PRIMARY KEY REFERENCES public.stores(id) ON DELETE CASCADE,
  source TEXT NOT NULL DEFAULT 'jalan' CHECK (source IN ('jalan')),
  -- 出す順番どおり。[{ "title", "price", "duration", "url" }]
  plans JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (
    jsonb_typeof(plans) = 'array' AND jsonb_array_length(plans) <= 8 AND octet_length(plans::text) <= 16000
  ),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 読み書きはアプリのサーバー（service_role）だけ。ポリシーは作らない
ALTER TABLE public.store_booking_plans ENABLE ROW LEVEL SECURITY;
