-- Design handoff phase 8 (04-regras-e-api.md): locations and settings, shifts, tasks, stock and the
-- team log. Stock works like the stamps: the level is the sum of movements, and nothing is edited.

-- A generic "only grows" guard, like INV-01 for the ledger.
CREATE FUNCTION public.roots_append_only() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF current_setting('roots.ledger_maintenance', true) = 'on' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME;
END
$$;

CREATE TABLE public.locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 80),
  address text NOT NULL DEFAULT '' CHECK (length(address) <= 200),
  opens_at time NOT NULL DEFAULT '07:30',
  closes_at time NOT NULL DEFAULT '17:00',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (closes_at > opens_at)
);
SELECT public.roots_lock_down('public.locations');
INSERT INTO public.locations (name, address) VALUES ('Drury Street', '30 Drury Street, Dublin');

-- One row. Only the owner changes it (PainelAjustes).
CREATE TABLE public.app_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  shop_name text NOT NULL DEFAULT 'Roots' CHECK (length(btrim(shop_name)) BETWEEN 1 AND 80),
  -- What one regular coffee costs the shop; NULL means "don't guess" on Overview.
  reward_unit_cost_cents integer NULL CHECK (reward_unit_cost_cents IS NULL OR reward_unit_cost_cents BETWEEN 0 AND 10000),
  weekly_message_limit integer NOT NULL DEFAULT 2 CHECK (weekly_message_limit BETWEEN 0 AND 7),
  quiet_from time NOT NULL DEFAULT '21:00',
  quiet_until time NOT NULL DEFAULT '08:00',
  updated_by uuid NULL REFERENCES public.staff (id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER app_settings_touch_updated_at BEFORE UPDATE ON public.app_settings
  FOR EACH ROW EXECUTE FUNCTION public.roots_touch_updated_at();
SELECT public.roots_lock_down('public.app_settings');
INSERT INTO public.app_settings DEFAULT VALUES;

CREATE TABLE public.shifts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid NOT NULL REFERENCES public.staff (id),
  location_id uuid NOT NULL REFERENCES public.locations (id),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  created_by uuid NULL REFERENCES public.staff (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);
CREATE INDEX shifts_day_idx ON public.shifts (starts_at);
SELECT public.roots_lock_down('public.shifts');

-- Tasks and handover notes. Repeating tasks are done once per day (Dublin), recorded in task_checks.
CREATE TABLE public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL DEFAULT 'task' CHECK (kind IN ('task', 'note')),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 120),
  detail text NOT NULL DEFAULT '' CHECK (length(detail) <= 500),
  repeat text NOT NULL DEFAULT 'once' CHECK (repeat IN ('once', 'opening', 'closing', 'weekly')),
  due_at timestamptz NULL,
  -- NULL means anyone on shift.
  assignee_id uuid NULL REFERENCES public.staff (id) ON DELETE SET NULL,
  -- Where ticking it off leads, e.g. the stock count.
  link text NULL CHECK (link IS NULL OR link IN ('stock')),
  location_id uuid NULL REFERENCES public.locations (id),
  created_by uuid NOT NULL REFERENCES public.staff (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz NULL
);
SELECT public.roots_lock_down('public.tasks');

CREATE TABLE public.task_checks (
  task_id uuid NOT NULL REFERENCES public.tasks (id),
  day date NOT NULL,
  done boolean NOT NULL,
  staff_id uuid NOT NULL REFERENCES public.staff (id),
  created_at timestamptz NOT NULL DEFAULT now()
);
-- The latest row per task and day wins, so un-ticking is a new row too.
CREATE INDEX task_checks_latest_idx ON public.task_checks (task_id, day, created_at DESC);
CREATE TRIGGER task_checks_append_only BEFORE UPDATE OR DELETE ON public.task_checks
  FOR EACH ROW EXECUTE FUNCTION public.roots_append_only();
SELECT public.roots_lock_down('public.task_checks');

CREATE TABLE public.stock_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 80),
  unit text NOT NULL CHECK (length(btrim(unit)) BETWEEN 1 AND 30),
  category text NOT NULL DEFAULT 'Other' CHECK (length(category) <= 40),
  minimum integer NOT NULL DEFAULT 0 CHECK (minimum >= 0),
  position integer NOT NULL DEFAULT 0,
  location_id uuid NOT NULL REFERENCES public.locations (id),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
SELECT public.roots_lock_down('public.stock_items');

CREATE TABLE public.stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES public.stock_items (id),
  kind text NOT NULL CHECK (kind IN ('count', 'delivery', 'waste', 'unrecorded', 'correction')),
  delta integer NOT NULL,
  -- For a count, what was on the shelf (delta is the difference from the books).
  counted integer NULL CHECK (counted IS NULL OR counted >= 0),
  note text NULL CHECK (note IS NULL OR length(note) <= 200),
  staff_id uuid NOT NULL REFERENCES public.staff (id),
  idempotency_key text NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((kind = 'count') = (counted IS NOT NULL))
);
CREATE INDEX stock_movements_item_idx ON public.stock_movements (item_id, created_at DESC);
CREATE TRIGGER stock_movements_append_only BEFORE UPDATE OR DELETE ON public.stock_movements
  FOR EACH ROW EXECUTE FUNCTION public.roots_append_only();
SELECT public.roots_lock_down('public.stock_movements');

-- "Mark as ordered" in the panel; the counter checks the delivery against it.
CREATE TABLE public.stock_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES public.stock_items (id),
  quantity integer NOT NULL CHECK (quantity > 0),
  ordered_by uuid NOT NULL REFERENCES public.staff (id),
  ordered_at timestamptz NOT NULL DEFAULT now(),
  received_at timestamptz NULL
);
CREATE INDEX stock_orders_open_idx ON public.stock_orders (item_id) WHERE received_at IS NULL;
SELECT public.roots_lock_down('public.stock_orders');

-- What one product uses (PainelProduto, "What one uses").
CREATE TABLE public.product_recipes (
  product_id uuid NOT NULL REFERENCES public.products (id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES public.stock_items (id),
  amount text NOT NULL CHECK (length(btrim(amount)) BETWEEN 1 AND 40),
  PRIMARY KEY (product_id, item_id)
);
SELECT public.roots_lock_down('public.product_recipes');

-- The team log (PainelAtividades): nobody edits or deletes it.
CREATE TABLE public.staff_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid NOT NULL REFERENCES public.staff (id),
  area text NOT NULL CHECK (area IN ('stamps', 'stock', 'messages', 'team', 'tasks', 'menu', 'offers', 'settings', 'loyalty')),
  action text NOT NULL CHECK (length(action) <= 200),
  detail text NULL CHECK (detail IS NULL OR length(detail) <= 300),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX staff_audit_created_idx ON public.staff_audit (created_at DESC);
CREATE TRIGGER staff_audit_append_only BEFORE UPDATE OR DELETE ON public.staff_audit
  FOR EACH ROW EXECUTE FUNCTION public.roots_append_only();
CREATE TRIGGER staff_audit_no_truncate BEFORE TRUNCATE ON public.staff_audit
  FOR EACH STATEMENT EXECUTE FUNCTION public.roots_append_only();
SELECT public.roots_lock_down('public.staff_audit');

-- Starting stock list from the handoff (PainelEstoque). Levels start at zero until the first count.
INSERT INTO public.stock_items (name, unit, category, minimum, position, location_id)
SELECT v.name, v.unit, v.category, v.minimum, v.position, l.id
  FROM public.locations l
  CROSS JOIN (VALUES
    ('Oat milk', 'cartons', 'Drinks', 10, 1),
    ('Strawberries', 'punnets', 'Fruit', 6, 2),
    ('12 oz cups', 'sleeves', 'Packaging', 12, 3),
    ('Bananas', 'bunches', 'Fruit', 4, 4),
    ('Açaí', 'kg', 'Frozen', 10, 5),
    ('Coffee beans', 'kg', 'Drinks', 6, 6)
  ) AS v(name, unit, category, minimum, position);
