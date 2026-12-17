import "server-only";
import type { CustomerDetail, CustomerFilter, CustomerListItem } from "@/lib/types";
import { DomainError } from "../api-errors";
import { type Db, pool, query, queryOne } from "../db";
import { env } from "../env";
import { memberHistory } from "./history";
import { MEMBER_COLUMNS, type MemberRow, buildMember, programBalances, rawBalances } from "./members";
import { effectiveGoalSql, listActivePrograms } from "./programs";

// A visit is a day with at least one purchase, in the café's time zone.
const FILTERS: Record<CustomerFilter, string> = {
  all: "TRUE",
  regulars: "s.visits >= 4",
  new: "s.created_at > now() - interval '14 days'",
  close: `EXISTS (
            SELECT 1 FROM loyalty_events e
              JOIN loyalty_programs p ON p.id = e.program_id AND p.active
             WHERE e.member_id = s.id
             GROUP BY p.id, p.stamps_required
            HAVING GREATEST(SUM(e.stamps_delta), 0) % ${effectiveGoalSql("s.id", "p")}
                   = ${effectiveGoalSql("s.id", "p")} - 1)`,
  away: "s.last_visit < now() - interval '30 days'",
};

const escapeLike = (value: string) => value.replace(/[\\%_]/g, "\\$&");

/** API-S8. At most 200, most recent visit first. */
export async function listCustomers(
  filter: CustomerFilter,
  search: string | undefined,
  db: Db = pool(),
): Promise<CustomerListItem[]> {
  const rows = await query<Omit<CustomerListItem, "programs">>(
    `WITH s AS (
       SELECT m.id, a.first_name, a.last_name, a.email, m.created_at, m.marketing_opt_in,
              COUNT(DISTINCT (e.created_at AT TIME ZONE $1)::date)
                FILTER (WHERE e.event_type = 'purchase')::int AS visits,
              MAX(e.created_at) FILTER (WHERE e.event_type = 'purchase') AS last_visit
         FROM members m
         JOIN customer_accounts a ON a.id = m.account_id
         LEFT JOIN loyalty_events e ON e.member_id = m.id
        WHERE m.closed_at IS NULL
        GROUP BY m.id, a.id
     )
     SELECT s.id, s.first_name, s.last_name, s.email, s.visits, s.last_visit, s.created_at, s.marketing_opt_in
       FROM s
      WHERE ${FILTERS[filter]}
        AND ($2::text IS NULL
             OR (s.first_name || ' ' || s.last_name) ILIKE $2
             OR s.email ILIKE $2)
      ORDER BY s.last_visit DESC NULLS LAST, s.created_at DESC
      LIMIT 200`,
    [env().CAFE_TIME_ZONE, search ? `%${escapeLike(search)}%` : null],
    db,
  );
  const [programs, raw] = await Promise.all([
    listActivePrograms(db),
    rawBalances(
      rows.map((row) => row.id),
      db,
    ),
  ]);
  return rows.map((row) => ({ ...row, programs: programBalances(programs, raw.get(row.id)) }));
}

/** API-S9. Email and phone appear only here, for owners and managers (INV-13). */
export async function customerDetail(memberId: string, db: Db = pool()): Promise<CustomerDetail> {
  const row = await queryOne<
    MemberRow & { first_name: string; last_name: string; email: string; phone: string; has_wallet: boolean }
  >(
    `SELECT ${MEMBER_COLUMNS}, a.first_name, a.last_name, a.email, a.phone,
            EXISTS (SELECT 1 FROM apple_wallet_devices d WHERE d.pass_serial = m.id) AS has_wallet
       FROM members m
       JOIN customer_accounts a ON a.id = m.account_id
      WHERE m.id = $1 AND m.closed_at IS NULL`,
    [memberId],
    db,
  );
  if (!row) throw new DomainError("CUSTOMER_NOT_FOUND");
  const [member, history] = await Promise.all([buildMember(row, db), memberHistory(row.id, 100, db)]);
  return {
    member,
    account: { first_name: row.first_name, last_name: row.last_name, email: row.email, phone: row.phone },
    history,
    wallet: row.has_wallet ? "Apple" : null,
  };
}
