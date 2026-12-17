import "server-only";
import { quietAt } from "@/lib/messages";
import { DomainError } from "../api-errors";
import { apnsConfig, sendApns } from "../apns";
import { type Db, type Tx, pool, query, queryOne, withTransaction } from "../db";
import { env } from "../env";
import { effectiveGoalSql } from "../loyalty/programs";
import { enqueueWalletSync } from "../wallet-queue";
import { logStaffAction } from "./team-log";

// PainelNotificacoes and PtSend. Marketing goes only to people who said yes, at most
// the weekly limit each, never in quiet hours (both set on PainelAjustes, café time). Push leaves through
// push_queue after the response; the Wallet card shows the message on its next update.

export const AUDIENCES = ["everyone", "close", "away", "reward"] as const;
export type Audience = (typeof AUDIENCES)[number];
export const AUTOMATIC = ["one_to_go", "reward_ready", "missed_you", "birthday"] as const;
export type Automatic = (typeof AUTOMATIC)[number];
/** Read from app_settings in SQL, so a change on Settings applies to the next message. */
const WEEKLY_LIMIT = "(SELECT weekly_message_limit FROM app_settings)";

export type MessageLimits = { weekly: number; quietFrom: string; quietUntil: string };
export const DEFAULT_LIMITS: MessageLimits = { weekly: 2, quietFrom: "21:00", quietUntil: "08:00" };

export async function messageLimits(db: Db = pool()): Promise<MessageLimits> {
  const row = await queryOne<MessageLimits>(
    `SELECT weekly_message_limit AS weekly, to_char(quiet_from, 'HH24:MI') AS "quietFrom",
            to_char(quiet_until, 'HH24:MI') AS "quietUntil" FROM app_settings`,
    [],
    db,
  );
  return row ?? DEFAULT_LIMITS;
}

/** Cards for programs, with the member's balance and goal. */
const CARDS = `SELECT p.id, SUM(e.stamps_delta) AS balance, ${effectiveGoalSql("m.id", "p")} AS goal
                 FROM loyalty_events e JOIN loyalty_programs p ON p.id = e.program_id AND p.active
                WHERE e.member_id = m.id GROUP BY p.id, p.stamps_required`;
const LAST_VISIT = `(SELECT MAX(e.created_at) FROM loyalty_events e WHERE e.member_id = m.id AND e.event_type = 'purchase')`;

const AUDIENCE_SQL: Record<Audience, string> = {
  everyone: "TRUE",
  close: `EXISTS (SELECT 1 FROM (${CARDS}) c WHERE c.balance < c.goal AND c.goal - c.balance BETWEEN 1 AND 2)`,
  away: `${LAST_VISIT} < now() - interval '30 days'`,
  reward: `EXISTS (SELECT 1 FROM (${CARDS}) c WHERE c.balance >= c.goal)`,
};

/** Who can get a marketing message right now: said yes, has an account, under the weekly limit. */
const eligible = (audience: Audience) => `
  SELECT m.id FROM members m
   WHERE m.closed_at IS NULL AND m.account_id IS NOT NULL AND m.marketing_opt_in
     AND ${AUDIENCE_SQL[audience]}
     AND (SELECT count(*) FROM customer_notifications n
           WHERE n.member_id = m.id AND n.marketing AND n.created_at > now() - interval '7 days') < ${WEEKLY_LIMIT}`;

export async function reachFor(audience: Audience, db: Db = pool()): Promise<number> {
  const row = await queryOne<{ n: number }>(`SELECT count(*)::int AS n FROM (${eligible(audience)}) x`, [], db);
  return row?.n ?? 0;
}

export async function reachAll(db: Db = pool()): Promise<Record<Audience, number>> {
  const counts = await Promise.all(AUDIENCES.map((a) => reachFor(a, db)));
  return Object.fromEntries(AUDIENCES.map((a, i) => [a, counts[i]!])) as Record<Audience, number>;
}

/** "2026-12-18" + "10:30" in café time, as an instant (handles summer time). */
export function cafeInstant(day: string, time: string): Date {
  const naive = Date.parse(`${day}T${time}:00Z`);
  const offsetAt = (at: number) => {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: env().CAFE_TIME_ZONE,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).formatToParts(new Date(at));
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute")) - at;
  };
  const first = naive - offsetAt(naive);
  return new Date(naive - offsetAt(first));
}

/** Inside quiet hours, in café time. Quiet hours may cross midnight (21:00 to 08:00). */
export function isQuietHour(
  at: Date,
  limits: Pick<MessageLimits, "quietFrom" | "quietUntil"> = DEFAULT_LIMITS,
): boolean {
  const [hour, minute] = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: env().CAFE_TIME_ZONE,
  })
    .format(at)
    .split(":")
    .map(Number);
  return quietAt(hour! * 60 + minute!, limits);
}

type CampaignRow = {
  id: string;
  title: string;
  body: string;
  audience: Audience;
  channels: ("app" | "wallet")[];
};

/** Sends it to everyone eligible now, in the caller's transaction. Returns the reach. */
async function dispatch(tx: Tx, campaign: CampaignRow): Promise<number> {
  const members = await query<{ id: string; member_id: string }>(
    `INSERT INTO customer_notifications (member_id, campaign_id, marketing, title, body)
     SELECT x.id, $1, true, $2, $3 FROM (${eligible(campaign.audience)}) x
     ON CONFLICT (member_id, campaign_id) DO NOTHING
     RETURNING id, member_id`,
    [campaign.id, campaign.title, campaign.body],
    tx,
  );
  if (campaign.channels.includes("app") && members.length) {
    await query(
      `INSERT INTO push_queue (notification_id)
       SELECT n.id FROM customer_notifications n WHERE n.campaign_id = $1
          AND EXISTS (SELECT 1 FROM customer_push_devices d WHERE d.member_id = n.member_id)`,
      [campaign.id],
      tx,
    );
  }
  if (campaign.channels.includes("wallet")) {
    for (const m of members) await enqueueWalletSync(tx, m.member_id);
  }
  await query(
    `UPDATE campaigns SET status = 'sent', sent_at = now(), reach = $2 WHERE id = $1`,
    [campaign.id, members.length],
    tx,
  );
  return members.length;
}

export type NewCampaign = {
  title: string;
  body: string;
  audience: Audience;
  channels: ("app" | "wallet")[];
  /** null: now. */
  sendAt: string | null;
};

/** PtSend. "Now" goes out in the same transaction; "Later" waits for dispatchDueCampaigns. */
export async function createCampaign(
  input: NewCampaign,
  staffId: string,
  now = new Date(),
): Promise<{ id: string; status: "sent" | "scheduled"; reach: number }> {
  const sendAt = input.sendAt ? new Date(input.sendAt) : now;
  if (isQuietHour(sendAt, await messageLimits())) throw new DomainError("QUIET_HOURS");
  if (input.sendAt && sendAt.getTime() < now.getTime() - 60_000) throw new DomainError("SEND_TIME_PAST");
  return withTransaction(async (tx) => {
    const row = await queryOne<CampaignRow>(
      `INSERT INTO campaigns (title, body, audience, channels, send_at, created_by)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, title, body, audience, channels`,
      [input.title.trim(), input.body.trim(), input.audience, input.channels, sendAt.toISOString(), staffId],
      tx,
    );
    const campaign = row!;
    if (input.sendAt) {
      await logStaffAction(
        { staffId, area: "messages", action: `Scheduled “${campaign.title}”`, detail: campaign.body },
        tx,
      );
      return { id: campaign.id, status: "scheduled" as const, reach: await reachFor(input.audience, tx) };
    }
    const reach = await dispatch(tx, campaign);
    await logStaffAction(
      {
        staffId,
        area: "messages",
        action: `Sent “${campaign.title}” to ${reach} ${reach === 1 ? "person" : "people"}`,
        detail: campaign.body,
      },
      tx,
    );
    return { id: campaign.id, status: "sent" as const, reach };
  });
}

/** Scheduled ones whose time has come. Never in quiet hours: a late one waits until 8am. */
export async function dispatchDueCampaigns(now = new Date()): Promise<number> {
  if (isQuietHour(now, await messageLimits())) return 0;
  let sent = 0;
  for (;;) {
    const done = await withTransaction(async (tx) => {
      const row = await queryOne<CampaignRow & { created_by: string }>(
        `SELECT id, title, body, audience, channels, created_by FROM campaigns
          WHERE status = 'scheduled' AND send_at <= now()
          ORDER BY send_at LIMIT 1 FOR UPDATE SKIP LOCKED`,
        [],
        tx,
      );
      if (!row) return false;
      await dispatch(tx, row);
      return true;
    });
    if (!done) break;
    sent += 1;
  }
  await sendMissedYou();
  return sent;
}

export async function cancelCampaign(id: string, staffId: string): Promise<void> {
  await withTransaction(async (tx) => {
    const row = await queryOne<{ title: string; status: string }>(
      `SELECT title, status FROM campaigns WHERE id = $1 FOR UPDATE`,
      [id],
      tx,
    );
    if (!row) throw new DomainError("CAMPAIGN_NOT_FOUND");
    if (row.status !== "scheduled") throw new DomainError("CAMPAIGN_ALREADY_SENT");
    await query(
      `UPDATE campaigns SET status = 'cancelled', cancelled_at = now(), cancelled_by = $2 WHERE id = $1`,
      [id, staffId],
      tx,
    );
    await logStaffAction({ staffId, area: "messages", action: `Cancelled “${row.title}”` }, tx);
  });
}

export type CampaignListItem = {
  id: string;
  title: string;
  audience: Audience;
  sendAt: string;
  status: "scheduled" | "sent" | "cancelled";
  reach: number | null;
  who: string;
};

export async function listCampaigns(limit = 20, db: Db = pool()): Promise<CampaignListItem[]> {
  return query<CampaignListItem>(
    `SELECT c.id, c.title, c.audience, c.send_at AS "sendAt", c.status, c.reach,
            COALESCE(NULLIF(split_part(btrim(s.name), ' ', 1), ''), 'the team') AS who
       FROM campaigns c JOIN staff s ON s.id = COALESCE(c.cancelled_by, c.created_by)
      ORDER BY (c.status = 'scheduled') DESC, c.send_at DESC
      LIMIT $1`,
    [limit],
    db,
  );
}

export type AutomaticRow = { key: Automatic; enabled: boolean; reach: number | null };

/** "Automatic": each switch and how many people it would reach today. */
export async function automaticMessages(db: Db = pool()): Promise<AutomaticRow[]> {
  const [rows, counts] = await Promise.all([
    query<{ key: Automatic; enabled: boolean }>(`SELECT key, enabled FROM automatic_messages`, [], db),
    queryOne<{ one_to_go: number; reward_ready: number; missed_you: number }>(
      `SELECT count(*) FILTER (WHERE EXISTS (SELECT 1 FROM (${CARDS}) c WHERE c.goal - c.balance = 1))::int AS one_to_go,
              count(*) FILTER (WHERE EXISTS (SELECT 1 FROM (${CARDS}) c WHERE c.balance >= c.goal))::int AS reward_ready,
              count(*) FILTER (WHERE ${MISSED_YOU_WHERE})::int AS missed_you
         FROM members m WHERE m.closed_at IS NULL AND m.account_id IS NOT NULL`,
      [],
      db,
    ),
  ]);
  const enabled = new Map(rows.map((r) => [r.key, r.enabled]));
  return AUTOMATIC.map((key) => ({
    key,
    enabled: enabled.get(key) ?? false,
    reach: key === "birthday" ? null : (counts?.[key] ?? 0),
  }));
}

export async function automaticEnabled(key: Automatic, db: Db = pool()): Promise<boolean> {
  const row = await queryOne<{ enabled: boolean }>(`SELECT enabled FROM automatic_messages WHERE key = $1`, [key], db);
  return row?.enabled ?? false;
}

export async function setAutomatic(key: Automatic, enabled: boolean, staffId: string): Promise<void> {
  if (key === "birthday" && enabled) throw new DomainError("NO_BIRTHDAYS");
  await withTransaction(async (tx) => {
    await query(
      `UPDATE automatic_messages SET enabled = $2, updated_by = $3, updated_at = now() WHERE key = $1`,
      [key, enabled, staffId],
      tx,
    );
    await logStaffAction(
      { staffId, area: "messages", action: `${enabled ? "Turned on" : "Turned off"} “${AUTOMATIC_TITLE[key]}”` },
      tx,
    );
  });
}

export const AUTOMATIC_TITLE: Record<Automatic, string> = {
  one_to_go: "One stamp to go",
  reward_ready: "Reward ready",
  missed_you: "We’ve missed you",
  birthday: "Happy birthday",
};

// "We’ve missed you": 30 days without a visit, said yes to offers, once per 30 days, and it
// counts towards the weekly limit like any other marketing message.
const MISSED_YOU_WHERE = `m.marketing_opt_in AND ${LAST_VISIT} < now() - interval '30 days'
  AND NOT EXISTS (SELECT 1 FROM customer_notifications n
                   WHERE n.member_id = m.id AND n.automatic = 'missed_you' AND n.created_at > now() - interval '30 days')
  AND (SELECT count(*) FROM customer_notifications n
        WHERE n.member_id = m.id AND n.marketing AND n.created_at > now() - interval '7 days') < ${WEEKLY_LIMIT}`;

async function sendMissedYou(): Promise<void> {
  if (!(await automaticEnabled("missed_you"))) return;
  await withTransaction(async (tx) => {
    await query(
      `WITH sent AS (
         INSERT INTO customer_notifications (member_id, automatic, marketing, title, body)
         SELECT m.id, 'missed_you', true, 'We’ve missed you', 'Your card is right where you left it. Come by for a coffee.'
           FROM members m
          WHERE m.closed_at IS NULL AND m.account_id IS NOT NULL AND ${MISSED_YOU_WHERE}
         RETURNING id, member_id)
       INSERT INTO push_queue (notification_id)
       SELECT s.id FROM sent s WHERE EXISTS (SELECT 1 FROM customer_push_devices d WHERE d.member_id = s.member_id)`,
      [],
      tx,
    );
  });
}

/** Sends what is due over APNs. With no key configured, the jobs wait in the queue. */
export async function processPushQueue(limit = 50): Promise<number> {
  const bundleId = env().IOS_BUNDLE_ID;
  if (!apnsConfig() || !bundleId) return 0;
  const jobs = await query<{
    notification_id: string;
    member_id: string;
    title: string;
    body: string;
    attempts: number;
  }>(
    `UPDATE push_queue q SET locked_until = now() + interval '2 minutes', attempts = q.attempts + 1
       FROM customer_notifications n
      WHERE n.id = q.notification_id
        AND q.notification_id IN (SELECT notification_id FROM push_queue
                                   WHERE next_attempt_at <= now() AND (locked_until IS NULL OR locked_until < now())
                                   ORDER BY next_attempt_at LIMIT $1 FOR UPDATE SKIP LOCKED)
      RETURNING q.notification_id, n.member_id, n.title, n.body, q.attempts`,
    [limit],
  );
  for (const job of jobs) {
    const devices = await query<{ device_token: string }>(
      `SELECT device_token FROM customer_push_devices WHERE member_id = $1`,
      [job.member_id],
    );
    const results = await sendApns(
      devices.map((d) => ({
        deviceToken: d.device_token,
        topic: bundleId,
        pushType: "alert" as const,
        payload: { aps: { alert: { title: job.title, body: job.body }, sound: "default" }, screen: "notifications" },
      })),
    );
    const gone = results.filter((r) => r.status === 410).map((r) => r.deviceToken);
    if (gone.length) {
      await query(`DELETE FROM customer_push_devices WHERE member_id = $1 AND device_token = ANY($2::text[])`, [
        job.member_id,
        gone,
      ]);
    }
    const failed = results.some((r) => r.status >= 500 || r.status === 0 || r.status === 429);
    if (!failed || job.attempts >= 10) {
      await query(`DELETE FROM push_queue WHERE notification_id = $1`, [job.notification_id]);
    } else {
      await query(
        `UPDATE push_queue SET locked_until = NULL,
                next_attempt_at = now() + make_interval(secs => LEAST(3600, 30 * power(2, attempts - 1)))
          WHERE notification_id = $1`,
        [job.notification_id],
      );
    }
  }
  return jobs.length;
}

export type CustomerMessage = { id: string; title: string; body: string; created_at: string };

/** Avisos: what was sent to this account in the last 30 days, newest first (ownership by account). */
export async function customerMessages(accountId: string, db: Db = pool()): Promise<CustomerMessage[]> {
  return query<CustomerMessage>(
    `SELECT n.id, n.title, n.body, n.created_at FROM customer_notifications n
       JOIN members m ON m.id = n.member_id AND m.account_id = $1 AND m.closed_at IS NULL
      WHERE n.created_at > now() - interval '30 days'
      ORDER BY n.created_at DESC LIMIT 20`,
    [accountId],
    db,
  );
}
