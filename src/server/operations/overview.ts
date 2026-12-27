import "server-only";
import { overlapToday } from "@/lib/offers";
import { type Db, pool, query, queryOne } from "../db";
import { env } from "../env";
import { listPromotions } from "../loyalty/promotions";
import { clockAlertsToday } from "./clock";

// PainelGeral. Everything is read from the ledgers; nothing here is stored.

export type NeedsYou = { kind: "stock" | "tasks" | "offers" | "clock"; title: string; detail: string };

export type Overview = {
  hasStamps: boolean;
  cardsIssued: number;
  newThisWeek: number;
  /** Share of customers with two purchases or more, 0–100. */
  returningPct: number;
  rewardsRedeemed: number;
  /** Coffee rewards × what one regular coffee costs; null when the cost isn't set. */
  rewardCostCents: number | null;
  unitCostCents: number | null;
  stampsPerDay: { date: string; stamps: number }[];
  needsYou: NeedsYou[];
  location: { name: string; opensAt: string; closesAt: string };
};

export async function overview(db: Db = pool()): Promise<Overview> {
  const { CAFE_TIME_ZONE: tz, REWARD_UNIT_COST_EUR } = env();
  const [summary, days, lowStock, lateTasks, location, offers] = await Promise.all([
    queryOne<{
      has_stamps: boolean;
      cards: number;
      new_week: number;
      returning: number;
      redeemed: number;
      coffee_redeemed: number;
      unit_cents: number | null;
    }>(
      `SELECT EXISTS (SELECT 1 FROM loyalty_events WHERE event_type = 'purchase') AS has_stamps,
              (SELECT COUNT(*) FROM members WHERE closed_at IS NULL AND account_id IS NOT NULL)::int AS cards,
              (SELECT COUNT(*) FROM members WHERE closed_at IS NULL AND account_id IS NOT NULL
                 AND created_at > now() - interval '7 days')::int AS new_week,
              (SELECT COUNT(*) FROM (
                 SELECT e.member_id FROM loyalty_events e
                   JOIN members m ON m.id = e.member_id AND m.closed_at IS NULL AND m.account_id IS NOT NULL
                  WHERE e.event_type = 'purchase'
                  GROUP BY e.member_id
                 -- One sale writes one row per card in one transaction, so it shares created_at.
                 HAVING COUNT(DISTINCT e.created_at) >= 2) r)::int AS returning,
              (SELECT COUNT(*) FROM loyalty_events WHERE event_type = 'redemption')::int AS redeemed,
              (SELECT COUNT(*) FROM loyalty_events WHERE event_type = 'redemption' AND program_id = 'coffee')::int AS coffee_redeemed,
              (SELECT reward_unit_cost_cents FROM app_settings) AS unit_cents`,
      [],
      db,
    ),
    query<{ date: string; stamps: number }>(
      `WITH days AS (
         SELECT generate_series((now() AT TIME ZONE $1)::date - 13, (now() AT TIME ZONE $1)::date, interval '1 day')::date AS day
       )
       SELECT to_char(d.day, 'YYYY-MM-DD') AS date, COALESCE(SUM(e.stamps_delta), 0)::int AS stamps
         FROM days d
         LEFT JOIN loyalty_events e ON e.event_type = 'purchase' AND (e.created_at AT TIME ZONE $1)::date = d.day
        GROUP BY d.day ORDER BY d.day`,
      [tz],
      db,
    ),
    query<{ name: string; unit: string; level: number; minimum: number }>(
      `SELECT * FROM (
         SELECT i.name, i.unit, i.minimum, i.position,
                COALESCE((SELECT SUM(m.delta) FROM stock_movements m WHERE m.item_id = i.id), 0)::int AS level,
                EXISTS (SELECT 1 FROM stock_movements m WHERE m.item_id = i.id) AS counted,
                EXISTS (SELECT 1 FROM stock_orders o WHERE o.item_id = i.id AND o.received_at IS NULL) AS ordered
           FROM stock_items i WHERE i.active) s
        WHERE counted AND NOT ordered AND level < minimum
        ORDER BY level::float / NULLIF(minimum, 0), position
        LIMIT 3`,
      [],
      db,
    ),
    query<{ title: string }>(
      `SELECT t.title FROM tasks t
        WHERE t.kind = 'task' AND t.archived_at IS NULL AND t.repeat = 'once' AND t.due_at < now()
          AND NOT COALESCE((SELECT c.done FROM task_checks c WHERE c.task_id = t.id
                             ORDER BY c.day DESC, c.created_at DESC LIMIT 1), false)
        ORDER BY t.due_at`,
      [],
      db,
    ),
    queryOne<{ name: string; opens_at: string; closes_at: string }>(
      `SELECT name, to_char(opens_at, 'HH24:MI') AS opens_at, to_char(closes_at, 'HH24:MI') AS closes_at
         FROM locations WHERE active ORDER BY created_at LIMIT 1`,
      [],
      db,
    ),
    listPromotions(db),
  ]);
  if (!summary) throw new Error("overview summary returned nothing");

  const unitCostCents =
    summary.unit_cents ?? (REWARD_UNIT_COST_EUR === undefined ? null : Math.round(REWARD_UNIT_COST_EUR * 100));
  const needsYou: NeedsYou[] = [
    ...lowStock.map((item) => ({
      kind: "stock" as const,
      title: item.level <= 0 ? `${item.name} has run out` : `${item.name} is running low`,
      detail: `${Math.max(0, item.level)} ${item.unit}, keep at least ${item.minimum}`,
    })),
  ];
  const clash = overlapToday(offers, new Date());
  if (clash) {
    needsYou.push({
      kind: "offers",
      title: "Two offers overlap today",
      detail: `${clash.a.title} and ${clash.b.title}`,
    });
  }
  for (const alert of await clockAlertsToday(db)) needsYou.push({ kind: "clock", ...alert });
  if (lateTasks.length) {
    needsYou.push({
      kind: "tasks",
      title: lateTasks.length === 1 ? "1 task is late" : `${lateTasks.length} tasks are late`,
      detail: lateTasks
        .slice(0, 2)
        .map((t) => t.title)
        .join(" and "),
    });
  }

  return {
    hasStamps: summary.has_stamps,
    cardsIssued: summary.cards,
    newThisWeek: summary.new_week,
    returningPct: summary.cards ? Math.round((summary.returning / summary.cards) * 100) : 0,
    rewardsRedeemed: summary.redeemed,
    rewardCostCents: unitCostCents === null ? null : summary.coffee_redeemed * unitCostCents,
    unitCostCents,
    stampsPerDay: days,
    needsYou,
    location: {
      name: location?.name ?? "Roots",
      opensAt: location?.opens_at ?? "07:30",
      closesAt: location?.closes_at ?? "17:00",
    },
  };
}

/** Open cards with an account (PainelClientes header). */
export async function customerCount(db: Db = pool()): Promise<number> {
  const row = await queryOne<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM members WHERE closed_at IS NULL AND account_id IS NOT NULL`,
    [],
    db,
  );
  return row?.n ?? 0;
}
