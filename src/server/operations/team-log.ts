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
