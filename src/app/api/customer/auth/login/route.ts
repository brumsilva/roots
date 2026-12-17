import type { NextRequest } from "next/server";
import { loginSchema } from "@/lib/schemas";
import { HttpError, handle, json, parseBody } from "@/server/http";
import { authenticateCustomer } from "@/server/loyalty";
import { accountLimitKeys, clear, clientIp, enforce, loginLimits } from "@/server/rate-limit";
import { startSession } from "@/server/session";

/** API-C2. The attempt is counted before the password is checked (SEC-03). */
export const POST = handle(async (request: NextRequest) => {
  const { email, password } = await parseBody(request, loginSchema);
  const ip = clientIp(request.headers);
  await enforce(loginLimits("customer", email, ip));
  const account = await authenticateCustomer(email, password);
  if (!account) throw new HttpError(401, "That email and password don’t match.");
  await clear(accountLimitKeys("customer", email, ip));
  await startSession("customer", account);
  return json({ ok: true });
});
