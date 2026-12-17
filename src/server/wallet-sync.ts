import "server-only";
import { type Db, pool, query, queryOne } from "./db";
import { type WalletProvider, defaultProviders, loadWalletMember } from "./wallet";

// Spec §4.4: the persistent Wallet queue.

export const MAX_ATTEMPTS = 10;
const BATCH = 5;
const MAX_ROUNDS = 3;

/** min(3600, 30 × 2^(attempts − 1)) seconds. */
export const backoffSeconds = (attempts: number) => Math.min(3600, 30 * 2 ** Math.max(0, attempts - 1));

type Job = { member_id: string; version: number; attempts: number };

async function claimJobs(db: Db): Promise<Job[]> {
  return query<Job>(
    `WITH picked AS (
       SELECT member_id FROM wallet_sync_queue
        WHERE next_attempt_at <= now() AND (locked_until IS NULL OR locked_until < now())
        ORDER BY next_attempt_at
        LIMIT $1
        FOR UPDATE SKIP LOCKED
     )
     UPDATE wallet_sync_queue q
        SET locked_until = now() + interval '2 minutes', attempts = q.attempts + 1
       FROM picked
      WHERE q.member_id = picked.member_id
     RETURNING q.member_id, q.version, q.attempts`,
    [BATCH],
    db,
  );
}

async function runJob(job: Job, providers: WalletProvider[], db: Db) {
  let version = job.version;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const member = await loadWalletMember(job.member_id, db);
    if (member) {
      try {
        for (const provider of providers) {
          if (provider.available()) await provider.sync(member);
        }
      } catch (error) {
        console.error("[wallet] sync failed", job.member_id, error);
        if (job.attempts >= MAX_ATTEMPTS) {
          await query(`DELETE FROM wallet_sync_queue WHERE member_id = $1`, [job.member_id], db);
        } else {
          await query(
            `UPDATE wallet_sync_queue
                SET locked_until = NULL, next_attempt_at = now() + make_interval(secs => $2)
              WHERE member_id = $1`,
            [job.member_id, backoffSeconds(job.attempts)],
            db,
          );
        }
        return;
      }
    }
    // Done only if nothing new arrived while we synced; otherwise sync again with the new balance.
    const deleted = await query(
      `DELETE FROM wallet_sync_queue WHERE member_id = $1 AND version = $2 RETURNING member_id`,
      [job.member_id, version],
      db,
    );
    if (deleted.length > 0) return;
    const current = await queryOne<{ version: number }>(
      `SELECT version FROM wallet_sync_queue WHERE member_id = $1`,
      [job.member_id],
      db,
    );
    if (!current) return;
    version = current.version;
  }
  await query(
    `UPDATE wallet_sync_queue SET locked_until = NULL, next_attempt_at = now() WHERE member_id = $1`,
    [job.member_id],
    db,
  );
}

/** Runs after each stamp write and on every dashboard load. Returns how many jobs it handled. */
export async function processWalletQueue(
  options: { providers?: WalletProvider[]; db?: Db } = {},
): Promise<number> {
  const db = options.db ?? pool();
  const providers = options.providers ?? (await defaultProviders());
  const jobs = await claimJobs(db);
  for (const job of jobs) await runJob(job, providers, db);
  return jobs.length;
}
