-- Three stamp programs, staff roles, marketing opt-in, gender and promotions.

-- Programs -------------------------------------------------------------------

CREATE TABLE public.loyalty_programs (
  id text PRIMARY KEY CHECK (id ~ '^[a-z][a-z0-9_]{1,30}$'),
  name text NOT NULL,
  item_name text NOT NULL,
  stamps_required integer NOT NULL CHECK (stamps_required BETWEEN 1 AND 50),
  reward text NOT NULL,
  position integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
SELECT public.roots_lock_down('public.loyalty_programs');

INSERT INTO public.loyalty_programs (id, name, item_name, stamps_required, reward, position) VALUES
  ('coffee',   'Coffee',     'coffee',    10, '1 regular coffee, free', 1),
  ('bowl',     'Bowls',      'açaí bowl',  7, '1 small açaí, free',     2),
  ('sandwich', 'Sandwiches', 'sandwich',   6, '1 small açaí, free',     3);

-- Existing events were all coffee. A constant default fills old rows without
-- rewriting them, so the append-only trigger (INV-01) is not involved.
ALTER TABLE public.loyalty_events
  ADD COLUMN program_id text NOT NULL DEFAULT 'coffee' REFERENCES public.loyalty_programs (id);
ALTER TABLE public.loyalty_events ALTER COLUMN program_id DROP DEFAULT;
CREATE INDEX loyalty_events_member_program_idx ON public.loyalty_events (member_id, program_id);

-- Staff roles ------------------------------------------------------------------

ALTER TABLE public.staff
  ADD COLUMN role text NOT NULL DEFAULT 'barista' CHECK (role IN ('owner', 'manager', 'barista')),
  ADD COLUMN name text NULL;

-- Before roles existed every staff account could do everything; keep that access.
UPDATE public.staff SET role = 'owner';

-- Customer choices -------------------------------------------------------------

ALTER TABLE public.members
  ADD COLUMN marketing_opt_in boolean NOT NULL DEFAULT false; -- INV-10

ALTER TABLE public.customer_accounts
  ADD COLUMN gender text NULL
    CHECK (gender IN ('female', 'male', 'non_binary', 'prefer_not_to_say', 'self_described'));

-- Promotions ("On now") --------------------------------------------------------

CREATE TABLE public.promotions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  message text NOT NULL,
  starts_at timestamptz NULL,
  ends_at timestamptz NULL,
  active boolean NOT NULL DEFAULT true,
  created_by uuid NULL REFERENCES public.staff (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at)
);
CREATE INDEX promotions_created_idx ON public.promotions (created_at DESC);
SELECT public.roots_lock_down('public.promotions');
