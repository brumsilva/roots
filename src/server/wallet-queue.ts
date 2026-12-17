import "server-only";
import { type Db, query } from "./db";

/**
 * Spec §4.4 step 1. Runs inside the stamp transaction (INV-09). Several sales in a row
 * collapse into one pending update because `version` just goes up.
 */
export async function enqueueWalletSync(db: Db, memberId: string): Promise<void> {
  await query(
    `INSERT INTO wallet_sync_queue (member_id) VALUES ($1)
     ON CONFLICT (member_id) DO UPDATE SET
       version = wallet_sync_queue.version + 1,
       attempts = 0,
       next_attempt_at = now()`,
    [memberId],
    db,
  );
}
