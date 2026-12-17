import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { DomainError } from "./api-errors";
import { type Db, pool, queryOne, withTransaction, query } from "./db";
import { enqueueEmail } from "./email-queue";
import { env } from "./env";
import { hashPassword } from "./passwords";

// Customer password reset (design handoff: Forgot, NewPassword, EmailReset; 02_accounts.sql).
// Only the sha256 of the token is stored. A link works once, for 30 minutes, and the answer to
// "send me a link" never says whether the email has an account.

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function requestPasswordReset(email: string, origin: string, db: Db = pool()): Promise<void> {
  const account = await queryOne<{ id: string; first_name: string }>(
    `SELECT a.id, a.first_name FROM customer_accounts a
       JOIN members m ON m.account_id = a.id AND m.closed_at IS NULL
      WHERE a.email = $1`,
    [email.toLowerCase()],
    db,
  );
  if (!account) return;
  const token = randomBytes(32).toString("base64url");
  await withTransaction(async (tx) => {
    // Only the newest link works.
    await query(
      `UPDATE password_resets SET used_at = now() WHERE account_id = $1 AND used_at IS NULL`,
      [account.id],
      tx,
    );
    await query(
      `INSERT INTO password_resets (account_id, token_hash) VALUES ($1, $2)`,
      [account.id, hashToken(token)],
      tx,
    );
    const base = env().PUBLIC_BASE_URL ?? origin;
    await enqueueEmail(
      email.toLowerCase(),
      "password_reset",
      { firstName: account.first_name, url: `${base}/reset/${token}` },
      tx,
    );
  });
}

/** The email the link is for, or null when it is used, expired or unknown. */
export async function peekPasswordReset(token: string, db: Db = pool()): Promise<{ email: string } | null> {
  const row = await queryOne<{ email: string }>(
    `SELECT a.email FROM password_resets r JOIN customer_accounts a ON a.id = r.account_id
      WHERE r.token_hash = $1 AND r.used_at IS NULL AND r.expires_at > now()`,
    [hashToken(token)],
    db,
  );
  return row ?? null;
}

/** Sets the password, burns the link and signs out every other session. */
export async function resetPassword(token: string, password: string): Promise<void> {
  const passwordHash = await hashPassword(password);
  await withTransaction(async (tx) => {
    const row = await queryOne<{ id: string; account_id: string }>(
      `SELECT id, account_id FROM password_resets
        WHERE token_hash = $1 AND account_id IS NOT NULL AND used_at IS NULL AND expires_at > now()
        FOR UPDATE`,
      [hashToken(token)],
      tx,
    );
    if (!row) throw new DomainError("RESET_LINK_EXPIRED");
    await query(`UPDATE password_resets SET used_at = now() WHERE id = $1`, [row.id], tx);
    await query(
      `UPDATE customer_accounts SET password_hash = $2, sessions_valid_after = now() WHERE id = $1`,
      [row.account_id, passwordHash],
      tx,
    );
  });
}
