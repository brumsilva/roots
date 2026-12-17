import type { NextRequest } from "next/server";
import { registerSchema } from "@/lib/schemas";
import { handle, json, parseBody } from "@/server/http";
import { registerCustomer } from "@/server/loyalty";
import { clientIp, enforce, registerLimits } from "@/server/rate-limit";
import { startSession } from "@/server/session";

/** API-C1 */
export const POST = handle(async (request: NextRequest) => {
  await enforce(registerLimits(clientIp(request.headers)));
  const body = await parseBody(request, registerSchema);
  const account = await registerCustomer(body);
  await startSession("customer", { id: account.accountId, email: account.email });
  return json({ ok: true, code: account.memberCode }, { status: 201 });
});
