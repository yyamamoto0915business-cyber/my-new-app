-- イベントの種類に「ウェビナー」（online）を足す
ALTER TABLE public.events DROP CONSTRAINT IF EXISTS events_kind_check;
ALTER TABLE public.events
  ADD CONSTRAINT events_kind_check CHECK (kind IN ('festival','marche','flea','live','class','sports','online','other'));
