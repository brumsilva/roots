-- Customer accounts, card ownership, push devices and the persistent Wallet sync queue.

CREATE TABLE public.customer_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  first_name text NOT NULL,
  last_name text NOT NULL,
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  phone text NOT NULL UNIQUE CHECK (phone ~ '^\+[1-9][0-9]{7,14}$'), -- E.164
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
SELECT public.roots_lock_down('public.customer_accounts');

-- Account ↔ card is 1:1, but a card can exist without an account (legacy anonymous card).
ALTER TABLE public.members
  ADD COLUMN account_id uuid NULL REFERENCES public.customer_accounts (id) ON DELETE SET NULL,
  ADD COLUMN wallet_apple_serial text NULL UNIQUE,
  -- INV-10: opt-ins start off and the card works the same without them.
  ADD COLUMN location_opt_in boolean NOT NULL DEFAULT false,
  ADD COLUMN closed_at timestamptz NULL;

CREATE UNIQUE INDEX members_account_id_unique
  ON public.members (account_id)
  WHERE account_id IS NOT NULL;

CREATE TABLE public.customer_push_devices (
  member_id uuid NOT NULL REFERENCES public.members (id) ON DELETE CASCADE,
  device_token text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (member_id, device_token)
);
SELECT public.roots_lock_down('public.customer_push_devices');

-- INV-09: enqueued in the same transaction as the stamps; processed after the response.
CREATE TABLE public.wallet_sync_queue (
  member_id uuid PRIMARY KEY REFERENCES public.members (id) ON DELETE CASCADE,
  version integer NOT NULL DEFAULT 1,
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  locked_until timestamptz NULL
);
CREATE INDEX wallet_sync_queue_next_attempt_idx ON public.wallet_sync_queue (next_attempt_at);
SELECT public.roots_lock_down('public.wallet_sync_queue');
