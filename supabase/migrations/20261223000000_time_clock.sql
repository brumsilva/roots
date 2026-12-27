-- Time clock (docs/clock-in-requirements.md): the team clocks in, takes breaks and clocks out in the
-- app, each tap with where it happened. Punches only grow: a fix is a new row that replaces or voids
-- an earlier one, like the stamps ledger (INV-01). Days and hours are derived, never stored.

-- Where the shop is, for the "at the shop" check (CLK-LOC-04), and its Toast restaurant (read only).
ALTER TABLE public.locations
  ADD COLUMN latitude double precision NULL CHECK (latitude BETWEEN -90 AND 90),
  ADD COLUMN longitude double precision NULL CHECK (longitude BETWEEN -180 AND 180),
  ADD COLUMN geofence_m integer NOT NULL DEFAULT 150 CHECK (geofence_m BETWEEN 50 AND 1000),
  ADD COLUMN toast_restaurant_guid text NULL CHECK (toast_restaurant_guid IS NULL OR length(toast_restaurant_guid) <= 64),
  ADD CONSTRAINT locations_coordinates_together CHECK ((latitude IS NULL) = (longitude IS NULL));

-- The same person in Toast POS (read only: Toast does not take punches from other systems).
ALTER TABLE public.staff
  ADD COLUMN toast_employee_guid text NULL UNIQUE CHECK (toast_employee_guid IS NULL OR length(toast_employee_guid) <= 64);

CREATE TABLE public.time_punches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid NOT NULL REFERENCES public.staff (id),
  location_id uuid NOT NULL REFERENCES public.locations (id),
  shift_id uuid NULL REFERENCES public.shifts (id) ON DELETE SET NULL,
  kind text NOT NULL CHECK (kind IN ('clock_in', 'break_start', 'break_end', 'clock_out')),
  -- The official time: the server's, or the phone's for a tap queued offline (CLK-RF-08).
  at timestamptz NOT NULL,
  device_at timestamptz NULL,
  source text NOT NULL CHECK (source IN ('app', 'offline', 'manager', 'auto')),
  -- Where (CLK-LOC). Coordinates are cleared after the retention period; the rest stays 3 years.
  latitude double precision NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NULL CHECK (longitude BETWEEN -180 AND 180),
  accuracy_m real NULL CHECK (accuracy_m >= 0),
  distance_m integer NULL CHECK (distance_m >= 0),
  geofence text NOT NULL CHECK (geofence IN ('inside', 'outside', 'unknown')),
  -- The reminder length the phone started for this break (15 or 30 minutes).
  break_minutes smallint NULL CHECK (break_minutes IN (15, 30)),
  -- A fix points at the punch it replaces (new time) or voids (removed).
  replaces_id uuid NULL REFERENCES public.time_punches (id),
  voids boolean NOT NULL DEFAULT false,
  reason text NULL CHECK (reason IS NULL OR length(btrim(reason)) BETWEEN 3 AND 200),
  created_by uuid NOT NULL REFERENCES public.staff (id),
  idempotency_key text NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((latitude IS NULL) = (longitude IS NULL)),
  CHECK (NOT voids OR replaces_id IS NOT NULL),
  CHECK (source <> 'manager' OR reason IS NOT NULL),
  CHECK (break_minutes IS NULL OR kind = 'break_start')
);
CREATE INDEX time_punches_staff_at_idx ON public.time_punches (staff_id, at DESC);
CREATE INDEX time_punches_at_idx ON public.time_punches (at DESC);
CREATE INDEX time_punches_replaces_idx ON public.time_punches (replaces_id) WHERE replaces_id IS NOT NULL;
-- Only the retention job may touch a row, and only to clear coordinates (roots.ledger_maintenance).
CREATE TRIGGER time_punches_append_only BEFORE UPDATE OR DELETE ON public.time_punches
  FOR EACH ROW EXECUTE FUNCTION public.roots_append_only();
SELECT public.roots_lock_down('public.time_punches');

-- "Subscribe to my shifts": one secret link per person, kept only as a hash (CLK-RF-41).
CREATE TABLE public.calendar_feeds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid NOT NULL REFERENCES public.staff (id),
  token_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz NULL
);
CREATE UNIQUE INDEX calendar_feeds_one_live_idx ON public.calendar_feeds (staff_id) WHERE revoked_at IS NULL;
SELECT public.roots_lock_down('public.calendar_feeds');

-- How long exact coordinates are kept (CLK-LOC-05). 90 days unless the owner changes it.
ALTER TABLE public.app_settings
  ADD COLUMN location_retention_days integer NOT NULL DEFAULT 90 CHECK (location_retention_days BETWEEN 30 AND 365);

-- Fixes to punches go to the team log under their own area.
ALTER TABLE public.staff_audit DROP CONSTRAINT staff_audit_area_check;
ALTER TABLE public.staff_audit ADD CONSTRAINT staff_audit_area_check
  CHECK (area IN ('stamps', 'stock', 'messages', 'team', 'tasks', 'menu', 'offers', 'settings', 'loyalty', 'clock'));
