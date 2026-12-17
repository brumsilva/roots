import { handle, json } from "@/server/http";
import { activePromotions } from "@/server/loyalty";
import { requireCustomer } from "@/server/session";

/** API-C10 */
export const GET = handle(async () => {
  await requireCustomer();
  return json({ promotions: await activePromotions() });
});
