import { handle, json } from "@/server/http";
import { clearPushTokens } from "@/server/loyalty";
import { currentCustomer, endSession } from "@/server/session";

/** API-C3. Signing out also stops push to this card. */
export const POST = handle(async () => {
  const customer = await currentCustomer();
  if (customer) await clearPushTokens(customer.accountId);
  await endSession("customer");
  return json({ ok: true });
});
