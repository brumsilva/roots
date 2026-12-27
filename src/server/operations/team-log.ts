import "server-only";
import { type Db, pool, query } from "../db";

// The team log (PainelAtividades). Rows are only ever added (staff_audit is append-only).

export const LOG_AREAS = [
  "stamps",
  "stock",
  "messages",
  "team",
  "tasks",
  "menu",
  "offers",
  "settings",
  "loyalty",
  "clock",
] as const;
export type LogArea = (typeof LOG_AREAS)[number];

export type LogEntry = {
  id: string;
  who: string;
  role: string;
  area: LogArea;
  action: string;
  detail: string | null;
  at: string;
};

/** Pass the transaction's client so the entry commits or rolls back with the change it describes. */
export async function logStaffAction(
  entry: { staffId: string; area: LogArea; action: string; detail?: string | null },
  db: Db = pool(),
): Promise<void> {
  await query(
    `INSERT INTO staff_audit (staff_id, area, action, detail) VALUES ($1, $2, $3, $4)`,
    [entry.staffId, entry.area, entry.action.slice(0, 200), entry.detail?.slice(0, 300) ?? null],
    db,
  );
}

/** Newest first. INV-13: first name and last initial, never the email. */
export async function teamLog(options: { area?: LogArea; limit?: number } = {}, db: Db = pool()): Promise<LogEntry[]> {
  return query<LogEntry>(
    `SELECT a.id, a.area, a.action, a.detail, a.created_at AS at, s.role,
            ${STAFF_SHORT_NAME} AS who
       FROM staff_audit a
       JOIN staff s ON s.id = a.staff_id
      WHERE ($1::text IS NULL OR a.area = $1)
      ORDER BY a.created_at DESC
      LIMIT $2`,
    [options.area ?? null, Math.min(options.limit ?? 100, 200)],
    db,
  );
}

/** "Júlia M." from staff s; "Team" when the name is missing. */
export const STAFF_SHORT_NAME = `COALESCE(
  NULLIF(btrim(split_part(btrim(s.name), ' ', 1) || ' ' ||
    COALESCE(NULLIF(left(regexp_replace(btrim(s.name), '^\\S+\\s*', ''), 1), '') || '.', '')), ''),
  'Team')`;

/**
 * PainelAtividades "Log": the team log plus every sale and reward from the ledger, newest first.
 * Customers appear as first name and last initial (INV-13).
 */
export async function activityLog(
  options: { area?: LogArea; limit?: number } = {},
  db: Db = pool(),
): Promise<LogEntry[]> {
  const area = options.area ?? null;
  return query<LogEntry>(
    `SELECT * FROM (
       SELECT a.id::text, a.area, a.action, a.detail, a.created_at AS at, s.role, ${STAFF_SHORT_NAME} AS who
         FROM staff_audit a JOIN staff s ON s.id = a.staff_id
        WHERE ($1::text IS NULL OR a.area = $1)
       UNION ALL
       SELECT e.id::text, 'stamps', CASE e.event_type
                WHEN 'purchase' THEN 'Added ' || e.stamps_delta || ' ' || p.item_name || ' stamp' ||
                                      CASE WHEN e.stamps_delta = 1 THEN '' ELSE 's' END || ' to ' || c.name
                ELSE 'Redeemed ' || p.reward || ' for ' || c.name END,
              e.note, e.created_at, s.role, ${STAFF_SHORT_NAME}
         FROM loyalty_events e
         JOIN staff s ON s.id = e.staff_id
         JOIN loyalty_programs p ON p.id = e.program_id
         JOIN members m ON m.id = e.member_id
         LEFT JOIN LATERAL (
           SELECT COALESCE(a.first_name || ' ' || left(a.last_name, 1) || '.', 'a card') AS name
             FROM (SELECT 1) one LEFT JOIN customer_accounts a ON a.id = m.account_id
         ) c ON true
        WHERE e.event_type IN ('purchase', 'redemption') AND ($1::text IS NULL OR $1 = 'stamps')
     ) log
     ORDER BY at DESC
     LIMIT $2`,
    [area, Math.min(options.limit ?? 100, 200)],
    db,
  );
}
