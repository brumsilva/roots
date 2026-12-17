import { handle, json } from "@/server/http";
import { customerActivity } from "@/server/loyalty";
import { requireCustomer } from "@/server/session";

/** API-C9: the 50 most recent events. */
export const GET = handle(async () => {
  const { accountId } = await requireCustomer();
  return json({ events: await customerActivity(accountId) });
});
