-- Design handoff (04-regras-e-api.md): "A new rule only applies to each person's next card. Whoever
-- already started finishes with the old one (member_programs.version_id, updated on redemption)."
-- loyalty_programs keeps the current rule, so everything that reads it keeps working; a pin in
-- member_programs overrides the goal and reward for a card started under an older version.

ALTER TABLE public.loyalty_programs
  ADD COLUMN color text NOT NULL DEFAULT 'blush' CHECK (color IN ('berry', 'peach', 'blush')),
  -- PainelFidelidade "Back to the customer": reward price ÷ (average price × stamps).
  ADD COLUMN avg_price_cents integer NULL CHECK (avg_price_cents IS NULL OR avg_price_cents BETWEEN 1 AND 100000),
  ADD COLUMN reward_price_cents integer NULL CHECK (reward_price_cents IS NULL OR reward_price_cents BETWEEN 1 AND 100000);

UPDATE public.loyalty_programs SET color = 'blush', avg_price_cents = 450, reward_price_cents = 450 WHERE id = 'coffee';
UPDATE public.loyalty_programs SET color = 'berry', avg_price_cents = 990, reward_price_cents = 690 WHERE id = 'bowl';
UPDATE public.loyalty_programs SET color = 'peach', avg_price_cents = 1200, reward_price_cents = 690 WHERE id = 'sandwich';

CREATE TABLE public.program_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id text NOT NULL REFERENCES public.loyalty_programs (id),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 40),
  reward text NOT NULL CHECK (length(btrim(reward)) BETWEEN 1 AND 60),
  stamps_required integer NOT NULL CHECK (stamps_required BETWEEN 1 AND 50),
  color text NOT NULL CHECK (color IN ('berry', 'peach', 'blush')),
  avg_price_cents integer NULL,
  reward_price_cents integer NULL,
  -- NULL for the versions this migration records from the starting rules.
  published_by uuid NULL REFERENCES public.staff (id),
  published_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX program_versions_latest_idx ON public.program_versions (program_id, published_at DESC);
CREATE TRIGGER program_versions_append_only BEFORE UPDATE OR DELETE ON public.program_versions
  FOR EACH ROW EXECUTE FUNCTION public.roots_append_only();
SELECT public.roots_lock_down('public.program_versions');

INSERT INTO public.program_versions (program_id, name, reward, stamps_required, color, avg_price_cents, reward_price_cents)
SELECT id, name, reward, stamps_required, color, avg_price_cents, reward_price_cents FROM public.loyalty_programs;

-- Only cards started under an older rule have a row. A redemption removes it.
CREATE TABLE public.member_programs (
  member_id uuid NOT NULL REFERENCES public.members (id),
  program_id text NOT NULL REFERENCES public.loyalty_programs (id),
  version_id uuid NOT NULL REFERENCES public.program_versions (id),
  pinned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (member_id, program_id)
);
SELECT public.roots_lock_down('public.member_programs');
