import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { StaffRole } from "@/lib/types";
import { DomainError } from "../api-errors";
import { type Db, pool, query, queryOne, withTransaction } from "../db";
import { enqueueEmail } from "../email-queue";
import { env } from "../env";
import { hashPassword } from "../passwords";
import { STAFF_SHORT_NAME, logStaffAction } from "./team-log";

// PainelEquipe, PtInvite, PtOff and InviteAccept. Only the sha256 of an invite token is stored;
// a link works once, for 7 days. Turning access off moves `sessions_valid_after`, so the person
// is signed out on their next request (INV-14).

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export type TeamMember = {
  id: string;
  who: string;
  role: StaffRole;
  active: boolean;
  lastSeenAt: string | null;
};

export type PendingInvite = { id: string; email: string; role: StaffRole; expiresAt: string };

/** Everyone who has been on the team: active first, then by name. Never the email (INV-13). */
export async function teamMembers(db: Db = pool()): Promise<TeamMember[]> {
  return query<TeamMember>(
    `SELECT s.id, CASE WHEN btrim(COALESCE(s.name, '')) = '' THEN 'No name yet' ELSE ${STAFF_SHORT_NAME} END AS who, s.role, s.active, s.last_seen_at AS "lastSeenAt"
       FROM staff s
      ORDER BY s.active DESC, array_position(ARRAY['owner','manager','barista'], s.role), s.name NULLS LAST`,
    [],
    db,
  );
}

/** Invites still waiting for someone to use them. Shown to managers, who sent them. */
export async function pendingInvites(db: Db = pool()): Promise<PendingInvite[]> {
  return query<PendingInvite>(
    `SELECT id, email, role, expires_at AS "expiresAt" FROM staff_invites
      WHERE used_at IS NULL AND revoked_at IS NULL AND expires_at > now()
      ORDER BY created_at DESC`,
    [],
    db,
  );
}

/** PtInvite. A new invite for the same email replaces the old one. */
export async function inviteStaff(input: {
  email: string;
  role: "barista" | "manager";
  invitedBy: string;
  origin: string;
}): Promise<{ id: string }> {
  const email = input.email.toLowerCase();
  const token = randomBytes(32).toString("base64url");
  return withTransaction(async (tx) => {
    const member = await queryOne(`SELECT 1 FROM staff WHERE email = $1 AND active`, [email], tx);
    if (member) throw new DomainError("ALREADY_ON_TEAM");
    const inviter = await queryOne<{ first: string }>(
      `SELECT COALESCE(NULLIF(split_part(btrim(name), ' ', 1), ''), 'Your manager') AS first FROM staff WHERE id = $1`,
      [input.invitedBy],
      tx,
    );
    await query(
      `UPDATE staff_invites SET revoked_at = now() WHERE email = $1 AND used_at IS NULL AND revoked_at IS NULL`,
      [email],
      tx,
    );
    const row = await queryOne<{ id: string }>(
      `INSERT INTO staff_invites (email, role, token_hash, invited_by) VALUES ($1, $2, $3, $4) RETURNING id`,
      [email, input.role, hashToken(token), input.invitedBy],
      tx,
    );
    const base = env().PUBLIC_BASE_URL ?? input.origin;
    await enqueueEmail(
      email,
      "staff_invite",
      { inviter: inviter?.first ?? "Your manager", role: input.role, url: `${base}/staff/invite/${token}` },
      tx,
    );
    await logStaffAction({ staffId: input.invitedBy, area: "team", action: `Invited a new ${input.role}` }, tx);
    return { id: row!.id };
  });
}

export type InviteView = { role: StaffRole; inviter: string; location: string };

/** InviteAccept: who sent it and for which role, or null when it is used, revoked or expired. */
export async function peekInvite(token: string, db: Db = pool()): Promise<InviteView | null> {
  const row = await queryOne<InviteView>(
    `SELECT i.role,
            COALESCE(NULLIF(split_part(btrim(s.name), ' ', 1), ''), 'Your manager') AS inviter,
            COALESCE((SELECT name FROM locations WHERE active ORDER BY created_at LIMIT 1), 'Roots') AS location
       FROM staff_invites i JOIN staff s ON s.id = i.invited_by
      WHERE i.token_hash = $1 AND i.used_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > now()`,
    [hashToken(token)],
    db,
  );
  return row ?? null;
}

/** Uses the invite: a new staff row, or the old one turned back on with the new role. */
export async function acceptInvite(input: {
  token: string;
  name: string;
  password: string;
}): Promise<{ id: string; email: string; role: StaffRole; name: string }> {
  const passwordHash = await hashPassword(input.password);
  return withTransaction(async (tx) => {
    const invite = await queryOne<{ id: string; email: string; role: StaffRole; invited_by: string }>(
      `SELECT id, email, role, invited_by FROM staff_invites
        WHERE token_hash = $1 AND used_at IS NULL AND revoked_at IS NULL AND expires_at > now()
        FOR UPDATE`,
      [hashToken(input.token)],
      tx,
    );
    if (!invite) throw new DomainError("INVITE_EXPIRED");
    await query(`UPDATE staff_invites SET used_at = now() WHERE id = $1`, [invite.id], tx);
    const staff = await queryOne<{ id: string; email: string; role: StaffRole; name: string }>(
      `INSERT INTO staff (email, password_hash, role, name, last_seen_at) VALUES ($1, $2, $3, $4, now())
       ON CONFLICT (email) DO UPDATE
         SET password_hash = EXCLUDED.password_hash, role = EXCLUDED.role, name = EXCLUDED.name,
             active = true, sessions_valid_after = now(), last_seen_at = now()
         WHERE staff.active = false
       RETURNING id, email, role, name`,
      [invite.email, passwordHash, invite.role, input.name.trim()],
      tx,
    );
    if (!staff) throw new DomainError("ALREADY_ON_TEAM");
    await logStaffAction({ staffId: staff.id, area: "team", action: `Joined the team as ${invite.role}` }, tx);
    return staff;
  });
}

/** PtOff, and turning access back on. Owners change anyone; managers never touch an owner. */
export async function setStaffAccess(input: {
  staffId: string;
  active: boolean;
  actor: { id: string; role: StaffRole };
}): Promise<void> {
  if (input.staffId === input.actor.id) throw new DomainError("CANT_CHANGE_SELF");
  await withTransaction(async (tx) => {
    // Lock the owners first, so two owners can't turn each other off at once.
    await query(`SELECT id FROM staff WHERE role = 'owner' AND active FOR UPDATE`, [], tx);
    const target = await queryOne<{ role: StaffRole; active: boolean; who: string }>(
      `SELECT s.role, s.active, ${STAFF_SHORT_NAME} AS who FROM staff s WHERE s.id = $1 FOR UPDATE`,
      [input.staffId],
      tx,
    );
    if (!target) throw new DomainError("STAFF_NOT_FOUND");
    if (target.role === "owner" && input.actor.role !== "owner") throw new DomainError("CANT_CHANGE_OWNER");
    if (target.active === input.active) return;
    if (!input.active && target.role === "owner") {
      const owners = await queryOne<{ n: number }>(
        `SELECT count(*)::int AS n FROM staff WHERE role = 'owner' AND active`,
        [],
        tx,
      );
      if ((owners?.n ?? 0) <= 1) throw new DomainError("LAST_OWNER");
    }
    await query(
      input.active
        ? `UPDATE staff SET active = true WHERE id = $1`
        : `UPDATE staff SET active = false, sessions_valid_after = now() WHERE id = $1`,
      [input.staffId],
      tx,
    );
    await logStaffAction(
      {
        staffId: input.actor.id,
        area: "team",
        action: input.active ? `Turned ${target.who}’s access back on` : `Turned off ${target.who}’s access`,
      },
      tx,
    );
  });
}

export type DayShift = { staffId: string; who: string; starts: string; ends: string };

/** Every shift on the café's day, finished or not, as Dublin "HH:MM". */
export async function shiftsToday(db: Db = pool()): Promise<DayShift[]> {
  const { CAFE_TIME_ZONE: tz } = env();
  return query<DayShift>(
    `SELECT sh.staff_id AS "staffId", ${STAFF_SHORT_NAME} AS who,
            to_char(sh.starts_at AT TIME ZONE $1, 'HH24:MI') AS starts,
            to_char(sh.ends_at AT TIME ZONE $1, 'HH24:MI') AS ends
       FROM shifts sh JOIN staff s ON s.id = sh.staff_id AND s.active
      WHERE (sh.starts_at AT TIME ZONE $1)::date = (now() AT TIME ZONE $1)::date
      ORDER BY sh.starts_at, sh.ends_at`,
    [tz],
    db,
  );
}
