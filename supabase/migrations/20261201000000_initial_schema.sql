-- Roots Café Club: initial schema.
-- Staff, cards (members), the stamp ledger, Apple Wallet devices and the login rate limit.
--
-- DB-02: every table has RLS on with no policies and no grants for anon/authenticated.
-- Only the Next.js server (the owning `postgres` role) reads and writes.

-- Locks a table down per DB-02. Every new table must call it.
CREATE FUNCTION public.roots_lock_down(target regclass) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  api_role text;
BEGIN
  EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', target);
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    -- The roles exist on Supabase; the guard keeps the migrations runnable on plain Postgres.
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format('REVOKE ALL ON TABLE %s FROM %I', target, api_role);
    END IF;
  END LOOP;
END
$$;
REVOKE ALL ON FUNCTION public.roots_lock_down(regclass) FROM PUBLIC;

CREATE FUNCTION public.roots_touch_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END
$$;

-- Staff ----------------------------------------------------------------------

CREATE TABLE public.staff (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  password_hash text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
SELECT public.roots_lock_down('public.staff');

-- Cards ----------------------------------------------------------------------

CREATE TABLE public.members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- SEC-06: 24 random bytes in base64url. It is the QR content, never a secret to grant stamps (INV-15).
  member_code text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER members_touch_updated_at
  BEFORE UPDATE ON public.members
  FOR EACH ROW EXECUTE FUNCTION public.roots_touch_updated_at();
SELECT public.roots_lock_down('public.members');

-- Ledger ---------------------------------------------------------------------

-- INV-01/INV-02: the balance is always SUM(stamps_delta); there is no balance column.
CREATE TABLE public.loyalty_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES public.members (id),
  staff_id uuid NULL REFERENCES public.staff (id),
  event_type text NOT NULL CHECK (event_type IN ('purchase', 'redemption', 'adjustment')),
  stamps_delta integer NOT NULL CHECK (stamps_delta <> 0),
  note text NULL,
  idempotency_key text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX loyalty_events_member_created_idx ON public.loyalty_events (member_id, created_at DESC);
CREATE INDEX loyalty_events_created_idx ON public.loyalty_events (created_at DESC);
SELECT public.roots_lock_down('public.loyalty_events');

-- INV-01: the ledger only grows. A correction is a new `adjustment` event.
-- Maintenance that truly needs a rewrite must opt in with SET LOCAL roots.ledger_maintenance = 'on'.
CREATE FUNCTION public.roots_ledger_append_only() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF current_setting('roots.ledger_maintenance', true) = 'on' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  RAISE EXCEPTION 'loyalty_events is append-only (INV-01)';
END
$$;
CREATE TRIGGER loyalty_events_append_only
  BEFORE UPDATE OR DELETE ON public.loyalty_events
  FOR EACH ROW EXECUTE FUNCTION public.roots_ledger_append_only();
CREATE TRIGGER loyalty_events_no_truncate
  BEFORE TRUNCATE ON public.loyalty_events
  FOR EACH STATEMENT EXECUTE FUNCTION public.roots_ledger_append_only();

-- Apple Wallet devices (PassKit web service) ---------------------------------

CREATE TABLE public.apple_wallet_devices (
  device_library_identifier text NOT NULL,
  push_token text NOT NULL,
  pass_serial uuid NOT NULL REFERENCES public.members (id) ON DELETE CASCADE,
  pass_type_identifier text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (device_library_identifier, pass_serial)
);
CREATE INDEX apple_wallet_devices_pass_serial_idx ON public.apple_wallet_devices (pass_serial);
SELECT public.roots_lock_down('public.apple_wallet_devices');

-- Rate limit (SEC-03) ---------------------------------------------------------

CREATE TABLE public.login_attempts (
  key text PRIMARY KEY, -- sha256 of the logical key, never the email itself
  attempts integer NOT NULL DEFAULT 0,
  window_started_at timestamptz NOT NULL DEFAULT now()
);
SELECT public.roots_lock_down('public.login_attempts');
