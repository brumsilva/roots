import { handle, json } from "@/server/http";
import { staffDashboard } from "@/server/loyalty";
import { requireStaff } from "@/server/session";
import { scheduleWalletQueue } from "@/server/stamp-effects";

/** API-S7. Also gives the Wallet queue another run. */
export const GET = handle(async () => {
  await requireStaff(["owner", "manager", "barista"]);
  scheduleWalletQueue();
  return json(await staffDashboard());
});
