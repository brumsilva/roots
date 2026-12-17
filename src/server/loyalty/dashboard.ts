import "server-only";
import type { Dashboard, DashboardEvent } from "@/lib/types";
import { type Db, pool, query, queryOne } from "../db";
import { env } from "../env";
import { STAFF_FIRST_NAME } from "./history";
import { effectiveGoalSql, listActivePrograms } from "./programs";

/** API-S7. "Today" is the café's day (CAFE_TIME_ZONE), not the server's. */
export async function staffDashboard(db: Db = pool()): Promise<Dashboard> {
  const { CAFE_TIME_ZONE: tz, REWARD_UNIT_COST_EUR: unitCost } = env();

  const [summary, recent, stampsPerDay, programs] = await Promise.all([
    queryOne<Omit<Dashboard["summary"], "rewardCostLast30DaysEur">>(
      `WITH today AS (SELECT (now() AT TIME ZONE $1)::date AS day)
       SELECT
         (SELECT COUNT(*) FROM members WHERE closed_at IS NULL AND account_id IS NOT NULL)::int AS customers,
         (SELECT COUNT(*) FROM members
           WHERE closed_at IS NULL AND account_id IS NOT NULL
             AND created_at > now() - interval '7 days')::int AS "newThisWeek",
         (SELECT COALESCE(SUM(stamps_delta), 0) FROM loyalty_events, today
           WHERE event_type = 'purchase' AND (created_at AT TIME ZONE $1)::date = today.day)::int AS "stampsToday",
         (SELECT COUNT(DISTINCT member_id) FROM loyalty_events, today
           WHERE event_type = 'purchase' AND (created_at AT TIME ZONE $1)::date = today.day)::int AS "visitsToday",
         (SELECT COUNT(*) FROM loyalty_events, today
           WHERE event_type = 'redemption' AND (created_at AT TIME ZONE $1)::date = today.day)::int AS "rewardsToday",
         (SELECT COUNT(*) FROM (
             SELECT e.member_id
               FROM loyalty_events e
               JOIN loyalty_programs p ON p.id = e.program_id AND p.active
               JOIN members m ON m.id = e.member_id AND m.closed_at IS NULL
              GROUP BY e.member_id, p.id, p.stamps_required
             HAVING SUM(e.stamps_delta) >= ${effectiveGoalSql("e.member_id", "p")}
           ) ready)::int AS "rewardsReady",
         (SELECT COUNT(*) FROM loyalty_events
           WHERE event_type = 'redemption' AND created_at > now() - interval '30 days')::int AS "rewardsLast30Days"`,
      [tz],
      db,
    ),
    query<DashboardEvent>(
      `SELECT e.id, e.member_id, a.first_name,
              CASE WHEN a.last_name IS NULL THEN NULL ELSE upper(left(a.last_name, 1)) || '.' END AS last_initial,
              ${STAFF_FIRST_NAME} AS staff_name,
              e.event_type, e.program_id, e.stamps_delta, e.created_at
         FROM loyalty_events e
         JOIN members m ON m.id = e.member_id
         LEFT JOIN customer_accounts a ON a.id = m.account_id
         LEFT JOIN staff s ON s.id = e.staff_id
        ORDER BY e.created_at DESC, e.id DESC
        LIMIT 20`,
      [],
      db,
    ),
    // §2.3: generate_series with a LEFT JOIN so quiet days show as zero.
    query<{ date: string; stamps: number }>(
      `WITH days AS (
         SELECT generate_series(
                  (now() AT TIME ZONE $1)::date - 13,
                  (now() AT TIME ZONE $1)::date,
                  interval '1 day')::date AS day
       )
       SELECT to_char(d.day, 'YYYY-MM-DD') AS date,
              COALESCE(SUM(e.stamps_delta), 0)::int AS stamps
         FROM days d
         LEFT JOIN loyalty_events e
           ON e.event_type = 'purchase' AND (e.created_at AT TIME ZONE $1)::date = d.day
        GROUP BY d.day
        ORDER BY d.day`,
      [tz],
      db,
    ),
    listActivePrograms(db),
  ]);

  if (!summary) throw new Error("dashboard summary returned nothing");
  return {
    summary: {
      ...summary,
      rewardCostLast30DaysEur:
        unitCost === undefined ? null : Math.round(summary.rewardsLast30Days * unitCost * 100) / 100,
    },
    recent,
    stampsPerDay,
    programs,
  };
}
