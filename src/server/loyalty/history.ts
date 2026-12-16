import "server-only";
import type { CustomerEvent } from "@/lib/types";
import { type Db, pool, query } from "../db";

/** INV-13: the history only shows the first name of whoever served. */
export const STAFF_FIRST_NAME = "NULLIF(split_part(COALESCE(s.name, ''), ' ', 1), '')";

export async function memberHistory(memberId: string, limit: number, db: Db = pool()): Promise<CustomerEvent[]> {
  return query<CustomerEvent>(
    `SELECT e.id, e.event_type, e.stamps_delta, e.note, e.created_at, e.program_id,
            ${STAFF_FIRST_NAME} AS staff_name
       FROM loyalty_events e
       LEFT JOIN staff s ON s.id = e.staff_id
      WHERE e.member_id = $1
      ORDER BY e.created_at DESC, e.id DESC
      LIMIT $2`,
    [memberId, limit],
    db,
  );
}
