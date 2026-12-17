import "server-only";
import type { CustomerEvent } from "@/lib/types";
import { type Db, pool, query } from "../db";

/** INV-13: the history only shows the first name of whoever served. */
export const STAFF_FIRST_NAME = "NULLIF(split_part(COALESCE(s.name, ''), ' ', 1), '')";

export async function memberHistory(memberId: string, limit: number, db: Db = pool()): Promise<CustomerEvent[]> {
  // balance_after: the running total of that card after the event (Atividade, "balance 7").
  return query<CustomerEvent>(
    `SELECT e.id, e.event_type, e.stamps_delta, e.note, e.created_at, e.program_id,
            ${STAFF_FIRST_NAME} AS staff_name, e.balance_after
       FROM (SELECT ev.*,
                    SUM(ev.stamps_delta) OVER (PARTITION BY ev.program_id ORDER BY ev.created_at, ev.id)::int AS balance_after
               FROM loyalty_events ev
              WHERE ev.member_id = $1) e
       LEFT JOIN staff s ON s.id = e.staff_id
      ORDER BY e.created_at DESC, e.id DESC
      LIMIT $2`,
    [memberId, limit],
    db,
  );
}
