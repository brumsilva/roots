-- Design handoff, phase 5 (database/02_accounts.sql), adapted to the current schema:
-- team invites, password resets, sign-in with Apple or Google, ending older sessions and the email queue.

ALTER TABLE public.staff
  ADD COLUMN last_seen_at timestamptz NULL,
  -- A session issued before this moment is no longer valid (password change, access turned off).
  ADD COLUMN sessions_valid_after timestamptz NOT NULL DEFAULT '-infinity';

ALTER TABLE public.customer_accounts
  -- Someone who signs in with Apple or Google may have no password. The phone stays required.
  ALTER COLUMN password_hash DROP NOT NULL,
  ADD COLUMN sessions_valid_after timestamptz NOT NULL DEFAULT '-infinity';

-- Invites. Only the hash of the token is stored; the link works once, for 7 days.
CREATE TABLE public.staff_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL CHECK (email = lower(email)),
  name text NULL,
  role text NOT NULL CHECK (role IN ('owner', 'manager', 'barista')),
  token_hash text NOT NULL UNIQUE,
  invited_by uuid NOT NULL REFERENCES public.staff (id),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days',
  used_at timestamptz NULL,
  revoked_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX staff_invites_email_idx ON public.staff_invites (email);
SELECT public.roots_lock_down('public.staff_invites');

-- Password resets. Only the hash is stored; the link works once, for 30 minutes.
CREATE TABLE public.password_resets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NULL REFERENCES public.customer_accounts (id) ON DELETE CASCADE,
  staff_id uuid NULL REFERENCES public.staff (id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '30 minutes',
  used_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((account_id IS NULL) <> (staff_id IS NULL))
);
SELECT public.roots_lock_down('public.password_resets');

CREATE TABLE public.customer_identities (
  provider text NOT NULL CHECK (provider IN ('apple', 'google')),
  provider_id text NOT NULL,
  account_id uuid NOT NULL REFERENCES public.customer_accounts (id) ON DELETE CASCADE,
  email text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (provider, provider_id),
  UNIQUE (account_id, provider)
);
SELECT public.roots_lock_down('public.customer_identities');

-- Same lock-and-retry model as wallet_sync_queue. Sent after the response; never undoes a write.
CREATE TABLE public.email_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient text NOT NULL,
  template text NOT NULL
    CHECK (template IN ('password_reset', 'staff_invite', 'data_export', 'confirm_email')),
  payload jsonb NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  locked_until timestamptz NULL,
  sent_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX email_queue_pending_idx ON public.email_queue (next_attempt_at) WHERE sent_at IS NULL;
SELECT public.roots_lock_down('public.email_queue');
