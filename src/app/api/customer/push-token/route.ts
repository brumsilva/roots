import type { NextRequest } from "next/server";
import { pushTokenSchema } from "@/lib/schemas";
import { handle, json, parseBody } from "@/server/http";
import { registerPushToken } from "@/server/loyalty";
import { requireCustomer } from "@/server/session";

/** API-C11 */
export const POST = handle(async (request: NextRequest) => {
  const { accountId } = await requireCustomer();
  const { token } = await parseBody(request, pushTokenSchema);
  await registerPushToken(accountId, token);
  return json({ ok: true });
});
