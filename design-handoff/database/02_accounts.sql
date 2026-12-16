-- RASCUNHO para a fase 5. Papéis da equipe, convites, recuperação de senha e entrada com Apple ou Google.

ALTER TABLE public.staff ADD COLUMN first_name TEXT;
ALTER TABLE public.staff ADD COLUMN last_name TEXT;
ALTER TABLE public.staff ADD COLUMN role TEXT NOT NULL DEFAULT 'barista' CHECK (role IN ('owner', 'manager', 'barista'));
ALTER TABLE public.staff ADD COLUMN last_seen_at TIMESTAMPTZ;
-- A conta mais antiga é a inicial, criada por STAFF_EMAIL.
UPDATE public.staff SET role = 'owner' WHERE id = (SELECT id FROM public.staff ORDER BY created_at LIMIT 1);

CREATE TABLE public.staff_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('manager', 'barista')),
  token_hash TEXT UNIQUE NOT NULL,
  invited_by UUID NOT NULL REFERENCES public.staff(id),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT now() + interval '7 days',
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Só o hash do token é guardado. O link vale uma vez, por 30 minutos.
CREATE TABLE public.password_resets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID REFERENCES public.customer_accounts(id) ON DELETE CASCADE,
  staff_id UUID REFERENCES public.staff(id) ON DELETE CASCADE,
  token_hash TEXT UNIQUE NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT now() + interval '30 minutes',
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((account_id IS NULL) <> (staff_id IS NULL))
);

-- Quem entra com Apple ou Google pode não ter senha. O celular continua obrigatório.
ALTER TABLE public.customer_accounts ALTER COLUMN password_hash DROP NOT NULL;
ALTER TABLE public.customer_accounts ADD COLUMN marketing_opt_in BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.customer_accounts ADD COLUMN marketing_opt_in_at TIMESTAMPTZ;
ALTER TABLE public.customer_accounts ADD COLUMN sessions_valid_after TIMESTAMPTZ NOT NULL DEFAULT '-infinity';
CREATE TABLE public.customer_identities (
  provider TEXT NOT NULL CHECK (provider IN ('apple', 'google')),
  provider_id TEXT NOT NULL,
  account_id UUID NOT NULL REFERENCES public.customer_accounts(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (provider, provider_id),
  UNIQUE (account_id, provider)
);

CREATE TABLE public.email_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient TEXT NOT NULL,
  template TEXT NOT NULL CHECK (template IN ('password_reset', 'staff_invite', 'data_export', 'confirm_email')),
  payload JSONB NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  locked_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.staff_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.password_resets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_queue ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.staff_invites, public.password_resets, public.customer_identities, public.email_queue FROM anon, authenticated;
