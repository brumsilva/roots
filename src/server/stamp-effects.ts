import "server-only";
import { after } from "next/server";
import type { ProgramChange } from "@/lib/types";
import { processWalletQueue } from "./wallet-sync";
import { sendStampPush } from "./push-notifications";

/**
 * INV-09: Wallet and push run after the HTTP response. A failure in them never undoes stamps;
 * the Wallet update was already queued in the stamp transaction and is retried with backoff.
 */
export function scheduleStampEffects(options: {
  memberId: string;
  replayed: boolean;
  changes?: ProgramChange[];
}) {
  if (options.replayed) return;
  after(async () => {
    const tasks: Promise<unknown>[] = [processWalletQueue()];
    const added = options.changes?.filter((change) => change.added > 0) ?? [];
    if (added.length > 0) tasks.push(sendStampPush(options.memberId, added));
    const results = await Promise.allSettled(tasks);
    for (const result of results) {
      if (result.status === "rejected") console.error("[effects] stamp effect failed", result.reason);
    }
  });
}

/** The dashboard also drains the queue, so a stuck update gets another chance (§4.4 step 5). */
export function scheduleWalletQueue() {
  after(async () => {
    await processWalletQueue().catch((error) => console.error("[effects] wallet queue failed", error));
  });
}
