import "server-only";
import { after } from "next/server";
import { processEmailQueue } from "./email-queue";
import { dispatchDueCampaigns, processPushQueue } from "./operations/campaigns";
import { processWalletQueue } from "./wallet-sync";
import { clearOldCoordinates, closeStale } from "./operations/clock";

/** Everything that leaves the café after a response: due messages, push, Wallet and email. */
export async function runJobs(): Promise<void> {
  const results = await Promise.allSettled([dispatchDueCampaigns(), closeStale(), clearOldCoordinates()]);
  results.push(...(await Promise.allSettled([processPushQueue(), processWalletQueue(), processEmailQueue()])));
  for (const result of results) {
    if (result.status === "rejected") console.error("[jobs] failed", result.reason);
  }
}

export function scheduleJobs() {
  after(runJobs);
}
