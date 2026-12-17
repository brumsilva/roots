-- PainelNotificacoes and PtSend: messages written by the team, sent now or later, plus the
-- automatic ones. Marketing goes only to people who said yes (marketing_opt_in), at most 2 a week,
-- never between 9pm and 8am (Europe/Dublin). Push goes out after the response, through a queue.

CREATE TABLE public.campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 40),
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 120),
  audience text NOT NULL CHECK (audience IN ('everyone', 'close', 'away', 'reward')),
  channels text[] NOT NULL CHECK (cardinality(channels) BETWEEN 1 AND 2 AND channels <@ ARRAY['app', 'wallet']),
  send_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'sent', 'cancelled')),
  reach integer NULL CHECK (reach >= 0),
  created_by uuid NOT NULL REFERENCES public.staff (id),
  sent_at timestamptz NULL,
  cancelled_at timestamptz NULL,
  cancelled_by uuid NULL REFERENCES public.staff (id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX campaigns_due_idx ON public.campaigns (send_at) WHERE status = 'scheduled';
SELECT public.roots_lock_down('public.campaigns');

-- What each customer was sent. Counts towards the weekly limit (marketing only) and feeds Avisos.
CREATE TABLE public.customer_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES public.members (id) ON DELETE CASCADE,
  campaign_id uuid NULL REFERENCES public.campaigns (id),
  automatic text NULL CHECK (automatic IN ('one_to_go', 'reward_ready', 'missed_you', 'birthday')),
  marketing boolean NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((campaign_id IS NULL) <> (automatic IS NULL)),
  UNIQUE (member_id, campaign_id)
);
CREATE INDEX customer_notifications_member_idx ON public.customer_notifications (member_id, created_at DESC);
SELECT public.roots_lock_down('public.customer_notifications');

-- Same lock-and-retry model as wallet_sync_queue. With no APNs key the jobs wait here.
CREATE TABLE public.push_queue (
  notification_id uuid PRIMARY KEY REFERENCES public.customer_notifications (id) ON DELETE CASCADE,
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  locked_until timestamptz NULL
);
CREATE INDEX push_queue_next_attempt_idx ON public.push_queue (next_attempt_at);
SELECT public.roots_lock_down('public.push_queue');

CREATE TABLE public.automatic_messages (
  key text PRIMARY KEY CHECK (key IN ('one_to_go', 'reward_ready', 'missed_you', 'birthday')),
  enabled boolean NOT NULL DEFAULT false,
  updated_by uuid NULL REFERENCES public.staff (id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
SELECT public.roots_lock_down('public.automatic_messages');
INSERT INTO public.automatic_messages (key, enabled) VALUES
  ('one_to_go', true), ('reward_ready', true), ('missed_you', false), ('birthday', false);
