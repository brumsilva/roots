import type { NextRequest } from "next/server";
import { loginSchema } from "@/lib/schemas";
import { HttpError, handle, json, parseBody } from "@/server/http";
import { authenticateStaff } from "@/server/loyalty";
import { accountLimitKeys, clear, clientIp, enforce, loginLimits } from "@/server/rate-limit";
import { startSession } from "@/server/session";

/** API-S1 */
export const POST = handle(async (request: NextRequest) => {
  const { email, password } = await parseBody(request, loginSchema);
  const ip = clientIp(request.headers);
  await enforce(loginLimits("staff", email, ip));
  const result = await authenticateStaff(email, password);
  if (!result.ok) {
    if (result.reason === "inactive") {
      throw new HttpError(403, "Your access is turned off. Ask a manager to turn it back on.");
    }
    throw new HttpError(401, "That email and password don’t match.");
  }
  await clear(accountLimitKeys("staff", email, ip));
  await startSession("staff", result.staff);
  // `name` is optional for old app builds (AG-06): the app shows it on the counter.
  return json({ ok: true, role: result.staff.role, name: result.staff.name });
});
