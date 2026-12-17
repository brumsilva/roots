-- RASCUNHO para a fase 2. Copie para uma migração nova em supabase/migrations (nunca edite as já aplicadas).
-- Três cartões por cliente: café, bowl e sanduíche. Os selos que já existem viram selos de café.

CREATE TABLE public.locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  opens_at TIME,
  closes_at TIME,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO public.locations (name, address) VALUES ('Drury Street', '30 Drury Street, Dublin');

CREATE TABLE public.loyalty_programs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT UNIQUE NOT NULL CHECK (key IN ('coffee', 'bowl', 'sandwich')),
  name TEXT NOT NULL,
  color TEXT NOT NULL CHECK (color IN ('blush', 'berry', 'peach')),
  position INTEGER NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

-- Uma regra publicada nunca muda: publicar cria outra versão.
CREATE TABLE public.program_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id UUID NOT NULL REFERENCES public.loyalty_programs(id),
  goal INTEGER NOT NULL CHECK (goal BETWEEN 2 AND 15),
  reward_label TEXT NOT NULL,
  item_price_cents INTEGER NOT NULL CHECK (item_price_cents > 0),
  reward_price_cents INTEGER NOT NULL CHECK (reward_price_cents > 0),
  published_by UUID REFERENCES public.staff(id),
  published_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX program_versions_current_idx ON public.program_versions(program_id, published_at DESC);

INSERT INTO public.loyalty_programs (key, name, color, position) VALUES
  ('coffee', 'Coffee club', 'blush', 1), ('bowl', 'Bowl club', 'berry', 2), ('sandwich', 'Sandwich club', 'peach', 3);
INSERT INTO public.program_versions (program_id, goal, reward_label, item_price_cents, reward_price_cents)
SELECT p.id, v.goal, v.reward, v.item, v.prize FROM public.loyalty_programs p JOIN (VALUES
  ('coffee', 10, '1 regular coffee', 450, 450),
  ('bowl', 7, '1 small açaí', 990, 690),
  ('sandwich', 6, '1 small açaí', 1200, 690)
) AS v(key, goal, reward, item, prize) ON v.key = p.key;

-- A regra que vale para o cartão em andamento de cada pessoa. Ela só troca depois de um resgate,
-- por isso quem já começou termina com a regra antiga.
CREATE TABLE public.member_programs (
  member_id UUID NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  program_id UUID NOT NULL REFERENCES public.loyalty_programs(id),
  version_id UUID NOT NULL REFERENCES public.program_versions(id),
  PRIMARY KEY (member_id, program_id)
);
INSERT INTO public.member_programs (member_id, program_id, version_id)
SELECT m.id, p.id, v.id FROM public.members m
CROSS JOIN public.loyalty_programs p JOIN public.program_versions v ON v.program_id = p.id;

ALTER TABLE public.loyalty_events ADD COLUMN program_id UUID REFERENCES public.loyalty_programs(id);
ALTER TABLE public.loyalty_events ADD COLUMN location_id UUID REFERENCES public.locations(id);
ALTER TABLE public.loyalty_events ADD COLUMN items INTEGER CHECK (items > 0);
UPDATE public.loyalty_events SET
  program_id = (SELECT id FROM public.loyalty_programs WHERE key = 'coffee'),
  location_id = (SELECT id FROM public.locations ORDER BY created_at LIMIT 1),
  items = CASE WHEN event_type = 'purchase' THEN stamps_delta END;
ALTER TABLE public.loyalty_events ALTER COLUMN program_id SET NOT NULL;
CREATE INDEX loyalty_events_balance_idx ON public.loyalty_events(member_id, program_id);

ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loyalty_programs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.program_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_programs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.locations, public.loyalty_programs, public.program_versions, public.member_programs FROM anon, authenticated;
