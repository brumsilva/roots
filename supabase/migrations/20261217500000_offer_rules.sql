-- Design handoff phase 6 (04-regras-e-api.md, "Avisos e ofertas"): offers with a kind, cards, days and
-- hours in Dublin time, and a per-person daily limit. Double stamps are worked out on the server when
-- the sale is recorded: loyalty_events.items is what was bought, stamps_delta what went on the card.

ALTER TABLE public.promotions
  ADD COLUMN kind text NOT NULL DEFAULT 'message' CHECK (kind IN ('stamps', 'price', 'extra', 'message')),
  -- Which cards it is about; empty means all.
  ADD COLUMN program_ids text[] NOT NULL DEFAULT '{}',
  -- ISO weekdays (1 = Monday) in the café's time zone; empty means every day.
  ADD COLUMN days smallint[] NOT NULL DEFAULT '{}' CHECK (days <@ ARRAY[1, 2, 3, 4, 5, 6, 7]::smallint[]),
  ADD COLUMN start_time time NULL,
  ADD COLUMN end_time time NULL,
  -- "2 a day each": items per person per day that get the offer. NULL means no limit.
  ADD COLUMN daily_limit smallint NULL CHECK (daily_limit IS NULL OR daily_limit BETWEEN 1 AND 20),
  -- Stamps per item while an "Extra stamps" offer runs. Two offers at once never add up: the bigger wins.
  ADD COLUMN multiplier smallint NOT NULL DEFAULT 2 CHECK (multiplier BETWEEN 2 AND 3),
  ADD CONSTRAINT promotions_hours_check CHECK (start_time IS NULL OR end_time IS NULL OR end_time > start_time);

ALTER TABLE public.loyalty_events
  ADD COLUMN items integer NULL CHECK (items IS NULL OR items BETWEEN 1 AND 20),
  ADD COLUMN promotion_id uuid NULL REFERENCES public.promotions (id);

CREATE INDEX loyalty_events_promotion_idx ON public.loyalty_events (promotion_id, member_id, created_at)
  WHERE promotion_id IS NOT NULL;
