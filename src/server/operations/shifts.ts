import "server-only";
import type { StaffRole } from "@/lib/types";
import { DomainError } from "../api-errors";
import { type Db, pool, query, queryOne, withTransaction } from "../db";
import { env } from "../env";
import { STAFF_SHORT_NAME, logStaffAction } from "./team-log";

// Who is on today (BalcaoMais) and what one person recorded today.

export type OnShift = { staffId: string; who: string; role: StaffRole; startsAt: string; endsAt: string };
export type Recorded = { id: string; what: string; detail: string; delta: number; at: string };

/** Shifts happening now, or starting later today. */
export async function onShiftToday(db: Db = pool()): Promise<OnShift[]> {
  const { CAFE_TIME_ZONE: tz } = env();
  return query<OnShift>(
    `SELECT sh.staff_id AS "staffId", s.role, sh.starts_at AS "startsAt", sh.ends_at AS "endsAt",
            ${STAFF_SHORT_NAME} AS who
       FROM shifts sh JOIN staff s ON s.id = sh.staff_id AND s.active
      WHERE sh.ends_at > now() AND (sh.starts_at AT TIME ZONE $1)::date = (now() AT TIME ZONE $1)::date
      ORDER BY sh.starts_at, sh.ends_at`,
    [tz],
    db,
  );
}

/** Stamps and stock this person recorded on the café's day, newest first. */
export async function recordedToday(staffId: string, db: Db = pool()): Promise<Recorded[]> {
  const { CAFE_TIME_ZONE: tz } = env();
  return query<Recorded>(
    `SELECT * FROM (
       SELECT e.id::text, e.created_at AS at, e.stamps_delta AS delta,
              CASE WHEN a.id IS NULL THEN 'Card without account'
                   ELSE a.first_name || COALESCE(' ' || left(a.last_name, 1) || '.', '') END AS what,
              p.name || CASE e.event_type WHEN 'redemption' THEN ', reward' WHEN 'adjustment' THEN ', correction' ELSE '' END AS detail
         FROM loyalty_events e
         JOIN members m ON m.id = e.member_id
         LEFT JOIN customer_accounts a ON a.id = m.account_id
         JOIN loyalty_programs p ON p.id = e.program_id
        WHERE e.staff_id = $2 AND (e.created_at AT TIME ZONE $1)::date = (now() AT TIME ZONE $1)::date
       UNION ALL
       SELECT sm.id::text, sm.created_at, sm.delta, i.name,
              CASE sm.kind WHEN 'count' THEN 'Count' WHEN 'delivery' THEN 'Delivery' WHEN 'waste' THEN 'Waste'
                           WHEN 'unrecorded' THEN 'Used' ELSE 'Correction' END
         FROM stock_movements sm JOIN stock_items i ON i.id = sm.item_id
        WHERE sm.staff_id = $2 AND sm.delta <> 0
          AND (sm.created_at AT TIME ZONE $1)::date = (now() AT TIME ZONE $1)::date
     ) today
     ORDER BY at DESC
     LIMIT 30`,
    [tz, staffId],
    db,
  );
}

/** The rota (managers). */
export async function addShift(input: { staffId: string; startsAt: string; endsAt: string; createdBy: string }) {
  return withTransaction(async (tx) => {
    const person = await queryOne<{ name: string | null }>(
      `SELECT name FROM staff WHERE id = $1 AND active`,
      [input.staffId],
      tx,
    );
    if (!person) throw new DomainError("STAFF_NOT_FOUND");
    const location = await queryOne<{ id: string }>(
      `SELECT id FROM locations WHERE active ORDER BY created_at LIMIT 1`,
      [],
      tx,
    );
    if (!location) throw new Error("no active location");
    const row = await queryOne<{ id: string }>(
      `INSERT INTO shifts (staff_id, location_id, starts_at, ends_at, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [input.staffId, location.id, input.startsAt, input.endsAt, input.createdBy],
      tx,
    );
    await logStaffAction(
      { staffId: input.createdBy, area: "team", action: `Added a shift for ${person.name ?? "a team member"}` },
      tx,
    );
    return row!;
  });
}

/** The café the counter is at. One shop for now (multi-shop is out of scope, spec §12). */
export async function currentLocation(
  db: Db = pool(),
): Promise<{ id: string; name: string; opensAt: string; closesAt: string }> {
  const row = await queryOne<{ id: string; name: string; opensAt: string; closesAt: string }>(
    `SELECT id, name, to_char(opens_at, 'HH24:MI') AS "opensAt", to_char(closes_at, 'HH24:MI') AS "closesAt"
       FROM locations WHERE active ORDER BY created_at LIMIT 1`,
    [],
    db,
  );
  return row ?? { id: "", name: "Roots", opensAt: "07:30", closesAt: "17:00" };
}

/** Everyone with access, for "Who" pickers (PtTask). */
export async function activeStaff(db: Db = pool()): Promise<{ id: string; who: string; role: StaffRole }[]> {
  return query(
    `SELECT s.id, s.role, ${STAFF_SHORT_NAME} AS who FROM staff s WHERE s.active ORDER BY s.name NULLS LAST`,
    [],
    db,
  );
}
