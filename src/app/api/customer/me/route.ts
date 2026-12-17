import type { NextRequest } from "next/server";
import { deleteAccountSchema, updateProfileSchema } from "@/lib/schemas";
import { DomainError } from "@/server/api-errors";
import { handle, json, parseBody } from "@/server/http";
import { deleteCustomerAccount, getCustomerProfile, updateCustomerProfile } from "@/server/loyalty";
import { accountLimitKeys, clear, clientIp, enforce, loginLimits } from "@/server/rate-limit";
import { endSession, requireCustomer } from "@/server/session";

/** API-C4 */
export const GET = handle(async () => {
  const { accountId } = await requireCustomer();
  const profile = await getCustomerProfile(accountId);
  if (!profile) throw new DomainError("PROFILE_NOT_FOUND");
  return json(profile);
});

/** API-C5. The email can't change here. */
export const PATCH = handle(async (request: NextRequest) => {
  const { accountId } = await requireCustomer();
  const body = await parseBody(request, updateProfileSchema);
  return json(await updateCustomerProfile(accountId, body));
});

/** API-C6, INV-11. Needs the password and uses the customer sign-in limit. */
export const DELETE = handle(async (request: NextRequest) => {
  const { accountId, email } = await requireCustomer();
  const body = await parseBody(request, deleteAccountSchema);
  const ip = clientIp(request.headers);
  await enforce(loginLimits("customer", email, ip));
  await deleteCustomerAccount(accountId, body.password);
  await clear(accountLimitKeys("customer", email, ip));
  await endSession("customer");
  return json({ ok: true });
});
