import "server-only";
import type { StaffMemberView, StaffRole } from "@/lib/types";
import { DomainError } from "../api-errors";
import { type Db, pool, query, queryOne } from "../db";
import { env } from "../env";
import { hashPassword, verifyPasswordOrDummy } from "../passwords";
import { buildMember, findOpenMemberByCode } from "./members";

export type StaffUser = {
  id: string;
  email: string;
  role: StaffRole;
  name: string | null;
};

/** INV-14: roles are read from the database on every request. */
export async function getActiveStaff(id: string, db: Db = pool()): Promise<StaffUser | null> {
  const row = await queryOne<StaffUser>(
    `SELECT id, email, role, name FROM staff WHERE id = $1 AND active`,
    [id],
    db,
  );
  return row ?? null;
}

/** SEC-09: the first owner comes from STAFF_EMAIL and STAFF_PASSWORD on their first sign-in. */
export async function ensureFirstOwner(email: string): Promise<void> {
  const { STAFF_EMAIL, STAFF_PASSWORD } = env();
  if (!STAFF_EMAIL || !STAFF_PASSWORD || email !== STAFF_EMAIL.trim().toLowerCase()) return;
  const existing = await queryOne(`SELECT 1 FROM staff WHERE email = $1`, [email]);
  if (existing) return;
  await query(
    `INSERT INTO staff (email, password_hash, role) VALUES ($1, $2, 'owner')
     ON CONFLICT (email) DO NOTHING`,
    [email, await hashPassword(STAFF_PASSWORD)],
  );
}

export type StaffSignIn =
  | { ok: true; staff: StaffUser }
  | { ok: false; reason: "wrong-password" | "inactive" };

export async function authenticateStaff(email: string, password: string): Promise<StaffSignIn> {
  await ensureFirstOwner(email);
  const row = await queryOne<StaffUser & { password_hash: string; active: boolean }>(
    `SELECT id, email, role, name, password_hash, active FROM staff WHERE email = $1`,
    [email],
  );
  if (!(await verifyPasswordOrDummy(password, row?.password_hash)) || !row) {
    return { ok: false, reason: "wrong-password" };
  }
  // Only reveal that access is off to someone who knows the password.
  if (!row.active) return { ok: false, reason: "inactive" };
  await query(`UPDATE staff SET last_seen_at = now() WHERE id = $1`, [row.id]);
  return { ok: true, staff: { id: row.id, email: row.email, role: row.role, name: row.name } };
}

/** API-S3. INV-13: first name and last initial, never the email. */
export async function staffMemberView(code: string): Promise<StaffMemberView> {
  const row = await findOpenMemberByCode(code);
  if (!row) throw new DomainError("MEMBER_NOT_FOUND");
  const [member, account] = await Promise.all([
    buildMember(row),
    row.account_id
      ? queryOne<{ first_name: string; last_name: string }>(
          `SELECT first_name, last_name FROM customer_accounts WHERE id = $1`,
          [row.account_id],
        )
      : Promise.resolve(undefined),
  ]);
  const initial = account?.last_name.trim().charAt(0).toUpperCase();
  return {
    ...member,
    first_name: account?.first_name ?? null,
    last_initial: initial ? `${initial}.` : null,
  };
}
