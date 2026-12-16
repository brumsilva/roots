import "server-only";
import { createHash } from "node:crypto";
import { type Db, pool, query, queryOne } from "./db";
import { HttpError } from "./http-error";
import type { SessionRole } from "./session-token";

// SEC-03. Counts the attempt before the password is checked, in one atomic statement.

export type Limit = { key: string; max: number; windowSeconds: number };

const FIFTEEN_MINUTES = 15 * 60;
const ONE_HOUR = 60 * 60;

const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");

export function loginLimits(role: SessionRole, email: string, ip: string): Limit[] {
  return [
    { key: `login:${role}:${email}:${ip}`, max: 10, windowSeconds: FIFTEEN_MINUTES },
    { key: `login:${role}:${email}`, max: 50, windowSeconds: FIFTEEN_MINUTES },
    { key: `login:address:${ip}`, max: 100, windowSeconds: FIFTEEN_MINUTES },
  ];
}

/** The keys a successful sign-in clears: the account's, never the address-wide one. */
export function accountLimitKeys(role: SessionRole, email: string, ip: string): string[] {
  return [`login:${role}:${email}:${ip}`, `login:${role}:${email}`];
}

export function registerLimits(ip: string): Limit[] {
  return [{ key: `register:address:${ip}`, max: 30, windowSeconds: ONE_HOUR }];
}

/** Used by forgot-password and invite acceptance: per address and per target. */
export function tokenLimits(kind: string, target: string, ip: string): Limit[] {
  return [
    { key: `${kind}:${target}`, max: 5, windowSeconds: ONE_HOUR },
    { key: `${kind}:address:${ip}`, max: 30, windowSeconds: ONE_HOUR },
  ];
}

export async function consume(limit: Limit, db: Db = pool()) {
  const row = await queryOne<{ attempts: number; retry_after: number }>(
    `INSERT INTO login_attempts AS a (key, attempts, window_started_at)
     VALUES ($1, 1, now())
     ON CONFLICT (key) DO UPDATE SET
       attempts = CASE WHEN a.window_started_at <= now() - make_interval(secs => $2)
                       THEN 1 ELSE a.attempts + 1 END,
       window_started_at = CASE WHEN a.window_started_at <= now() - make_interval(secs => $2)
                                THEN now() ELSE a.window_started_at END
     RETURNING attempts,
       GREATEST(1, CEIL(EXTRACT(EPOCH FROM
         (window_started_at + make_interval(secs => $2) - now()))))::int AS retry_after`,
    [hashKey(limit.key), limit.windowSeconds],
    db,
  );
  if (!row) throw new Error("rate limit upsert returned nothing");
  return { allowed: row.attempts <= limit.max, retryAfterSeconds: row.retry_after };
}

export function tooManyTries(retryAfterSeconds: number): HttpError {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return new HttpError(
    429,
    `Too many tries. Wait ${minutes} ${minutes === 1 ? "minute" : "minutes"} and try again.`,
    { headers: { "Retry-After": String(retryAfterSeconds) } },
  );
}

/** Consumes every limit and throws a 429 if any of them is over. */
export async function enforce(limits: Limit[], db: Db = pool()): Promise<void> {
  let retryAfter = 0;
  for (const limit of limits) {
    const result = await consume(limit, db);
    if (!result.allowed) retryAfter = Math.max(retryAfter, result.retryAfterSeconds);
  }
  if (retryAfter > 0) throw tooManyTries(retryAfter);
}

export async function clear(keys: string[], db: Db = pool()): Promise<void> {
  if (keys.length === 0) return;
  await query(`DELETE FROM login_attempts WHERE key = ANY($1::text[])`, [keys.map(hashKey)], db);
}

/** First value of `x-forwarded-for`. It can be forged, which is why limits also key on the account. */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || "unknown";
}
