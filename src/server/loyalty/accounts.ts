import "server-only";
import { randomBytes } from "node:crypto";
import type { CustomerDataExport, CustomerProfile, Gender } from "@/lib/types";
import { DomainError } from "../api-errors";
import { type Db, pool, query, queryOne, uniqueViolation, withTransaction } from "../db";
import { hashPassword, verifyPassword, verifyPasswordOrDummy } from "../passwords";
import { enqueueWalletSync } from "../wallet-queue";
import { memberHistory } from "./history";
import { MEMBER_COLUMNS, type MemberRow, buildMember, findOpenMemberByAccount, newMemberCode } from "./members";

type AccountRow = {
  id: string;
  first_name: string;
  last_name: string;
  gender: Gender | null;
  email: string;
  phone: string;
  created_at: string;
};

const ACCOUNT_COLUMNS = "a.id, a.first_name, a.last_name, a.gender, a.email, a.phone, a.created_at";

function rethrowTaken(error: unknown): never {
  const constraint = uniqueViolation(error);
  if (constraint !== null) {
    if (constraint.includes("email")) throw new DomainError("EMAIL_TAKEN");
    if (constraint.includes("phone")) throw new DomainError("PHONE_TAKEN");
  }
  throw error;
}

export type RegisterInput = {
  firstName: string;
  lastName: string;
  gender?: Gender | null;
  email: string;
  phone: string;
  password: string;
  locationOptIn: boolean;
  marketingOptIn: boolean;
  claimMemberCode?: string;
};

/** API-C1. Creates the account and its card (or claims a legacy anonymous card) atomically. */
export async function registerCustomer(input: RegisterInput) {
  const passwordHash = await hashPassword(input.password);

  return withTransaction(async (tx) => {
    const account = await queryOne<{ id: string; email: string }>(
      `INSERT INTO customer_accounts (first_name, last_name, gender, email, phone, password_hash)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, email`,
      [input.firstName, input.lastName, input.gender ?? null, input.email, input.phone, passwordHash],
      tx,
    ).catch(rethrowTaken);
    if (!account) throw new Error("account insert returned nothing");

    let member: { id: string; member_code: string } | undefined;
    if (input.claimMemberCode) {
      member = await queryOne(
        `UPDATE members SET account_id = $1, location_opt_in = $2, marketing_opt_in = $3
          WHERE member_code = $4 AND account_id IS NULL AND closed_at IS NULL
          RETURNING id, member_code`,
        [account.id, input.locationOptIn, input.marketingOptIn, input.claimMemberCode],
        tx,
      );
      if (!member) throw new DomainError("CARD_CLAIM_FAILED");
      if (input.locationOptIn) await enqueueWalletSync(tx, member.id);
    } else {
      member = await queryOne(
        `INSERT INTO members (member_code, account_id, location_opt_in, marketing_opt_in)
         VALUES ($1, $2, $3, $4)
         RETURNING id, member_code`,
        [newMemberCode(), account.id, input.locationOptIn, input.marketingOptIn],
        tx,
      );
    }
    if (!member) throw new Error("member insert returned nothing");
    return { accountId: account.id, email: account.email, memberId: member.id, memberCode: member.member_code };
  });
}

export async function authenticateCustomer(email: string, password: string) {
  const row = await queryOne<{ id: string; email: string; password_hash: string | null }>(
    `SELECT id, email, password_hash FROM customer_accounts WHERE email = $1`,
    [email],
  );
  const ok = await verifyPasswordOrDummy(password, row?.password_hash);
  return ok && row ? { id: row.id, email: row.email } : null;
}

export async function customerAccountExists(accountId: string, db: Db = pool()) {
  const row = await queryOne<{ id: string }>(`SELECT id FROM customer_accounts WHERE id = $1`, [accountId], db);
  return Boolean(row);
}

/** API-C4. Null when the account has no open card. */
export async function getCustomerProfile(accountId: string, db: Db = pool()): Promise<CustomerProfile | null> {
  const row = await queryOne<AccountRow & { member_id: string }>(
    `SELECT ${ACCOUNT_COLUMNS}, m.id AS member_id
       FROM customer_accounts a
       JOIN members m ON m.account_id = a.id AND m.closed_at IS NULL
      WHERE a.id = $1`,
    [accountId],
    db,
  );
  if (!row) return null;
  const memberRow = await findOpenMemberByAccount(accountId, db);
  if (!memberRow) return null;
  const member = await buildMember(memberRow, db);
  return {
    id: row.id,
    first_name: row.first_name,
    last_name: row.last_name,
    gender: row.gender,
    email: row.email,
    phone: row.phone,
    created_at: row.created_at,
    member,
  };
}

export type ProfileUpdate = {
  firstName: string;
  lastName: string;
  gender: Gender | null;
  phone: string;
  marketingOptIn: boolean;
  locationOptIn: boolean;
  /** Omitted by older app builds: then it stays as it was. */
  cardPushOptIn?: boolean;
};

/** API-C5. The email doesn't change here: that needs an email confirmation. */
export async function updateCustomerProfile(accountId: string, input: ProfileUpdate): Promise<CustomerProfile> {
  await withTransaction(async (tx) => {
    const member = await queryOne<MemberRow>(
      `SELECT ${MEMBER_COLUMNS} FROM members m
        WHERE m.account_id = $1 AND m.closed_at IS NULL
        FOR UPDATE`,
      [accountId],
      tx,
    );
    if (!member) throw new DomainError("PROFILE_NOT_FOUND");

    await query(
      `UPDATE customer_accounts SET first_name = $2, last_name = $3, gender = $4, phone = $5 WHERE id = $1`,
      [accountId, input.firstName, input.lastName, input.gender, input.phone],
      tx,
    ).catch(rethrowTaken);
    await query(
      `UPDATE members SET marketing_opt_in = $2, location_opt_in = $3,
              card_push_opt_in = COALESCE($4, card_push_opt_in)
        WHERE id = $1`,
      [member.id, input.marketingOptIn, input.locationOptIn, input.cardPushOptIn ?? null],
      tx,
    );
    // The pass only carries the café's location while location_opt_in is on.
    if (member.location_opt_in !== input.locationOptIn) await enqueueWalletSync(tx, member.id);
  });
  const profile = await getCustomerProfile(accountId);
  if (!profile) throw new DomainError("PROFILE_NOT_FOUND");
  return profile;
}

async function passwordHashFor(accountId: string, db: Db = pool()) {
  const row = await queryOne<{ password_hash: string | null }>(
    `SELECT password_hash FROM customer_accounts WHERE id = $1`,
    [accountId],
    db,
  );
  if (!row) throw new DomainError("PROFILE_NOT_FOUND");
  return row.password_hash;
}

/** API-C7. */
export async function changeCustomerPassword(accountId: string, current: string, next: string) {
  if (!(await verifyPassword(current, await passwordHashFor(accountId)))) {
    throw new DomainError("WRONG_CURRENT_PASSWORD");
  }
  await query(`UPDATE customer_accounts SET password_hash = $2 WHERE id = $1`, [
    accountId,
    await hashPassword(next),
  ]);
}

/**
 * INV-11. Needs the password. The events stay, without personal data; the old QR and
 * the Wallet pass stop working because the member code changes.
 */
export async function deleteCustomerAccount(accountId: string, password: string) {
  if (!(await verifyPassword(password, await passwordHashFor(accountId)))) {
    throw new DomainError("WRONG_PASSWORD");
  }
  await withTransaction(async (tx) => {
    const member = await queryOne<{ id: string }>(
      `SELECT id FROM members WHERE account_id = $1 FOR UPDATE`,
      [accountId],
      tx,
    );
    if (member) {
      await query(`DELETE FROM customer_push_devices WHERE member_id = $1`, [member.id], tx);
      await query(`DELETE FROM apple_wallet_devices WHERE pass_serial = $1`, [member.id], tx);
      await query(`DELETE FROM wallet_sync_queue WHERE member_id = $1`, [member.id], tx);
      await query(
        `UPDATE members SET
           member_code = $2, account_id = NULL, wallet_apple_serial = NULL,
           location_opt_in = false, marketing_opt_in = false, closed_at = now()
         WHERE id = $1`,
        [member.id, `closed-${randomBytes(18).toString("base64url")}`],
        tx,
      );
    }
    await query(`DELETE FROM customer_accounts WHERE id = $1`, [accountId], tx);
  });
}

/** INV-12. */
export async function exportCustomerData(accountId: string): Promise<CustomerDataExport> {
  const profile = await getCustomerProfile(accountId);
  if (!profile) throw new DomainError("PROFILE_NOT_FOUND");
  const history = await memberHistory(profile.member.id, 10_000);
  return {
    exportedAt: new Date().toISOString(),
    account: {
      first_name: profile.first_name,
      last_name: profile.last_name,
      gender: profile.gender,
      email: profile.email,
      phone: profile.phone,
      created_at: profile.created_at,
      member_code: profile.member.member_code,
    },
    choices: {
      marketingOptIn: profile.member.marketing_opt_in,
      locationOptIn: profile.member.location_opt_in,
      cardPushOptIn: profile.member.card_push_opt_in ?? true,
    },
    cards: profile.member.programs,
    history,
  };
}

/** API-C9: the 50 most recent events. */
export async function customerActivity(accountId: string) {
  const member = await findOpenMemberByAccount(accountId);
  if (!member) throw new DomainError("PROFILE_NOT_FOUND");
  return memberHistory(member.id, 50);
}

/** API-C11. Tokens are stored lower-case. */
export async function registerPushToken(accountId: string, token: string) {
  const member = await findOpenMemberByAccount(accountId);
  if (!member) throw new DomainError("PROFILE_NOT_FOUND");
  await query(
    `INSERT INTO customer_push_devices (member_id, device_token) VALUES ($1, $2)
     ON CONFLICT (member_id, device_token) DO NOTHING`,
    [member.id, token.toLowerCase()],
  );
}

/** API-C3: signing out stops push to this card. */
export async function clearPushTokens(accountId: string) {
  await query(
    `DELETE FROM customer_push_devices
      WHERE member_id IN (SELECT id FROM members WHERE account_id = $1)`,
    [accountId],
  );
}
