import type { NextRequest } from "next/server";
import { changePasswordSchema } from "@/lib/schemas";
import { handle, json, parseBody } from "@/server/http";
import { changeCustomerPassword } from "@/server/loyalty";
import { accountLimitKeys, clear, clientIp, enforce, loginLimits } from "@/server/rate-limit";
import { requireCustomer } from "@/server/session";

/** API-C7 */
export const POST = handle(async (request: NextRequest) => {
  const { accountId, email } = await requireCustomer();
  const { current, next } = await parseBody(request, changePasswordSchema);
  const ip = clientIp(request.headers);
  await enforce(loginLimits("customer", email, ip));
  await changeCustomerPassword(accountId, current, next);
  await clear(accountLimitKeys("customer", email, ip));
  return json({ ok: true });
});
