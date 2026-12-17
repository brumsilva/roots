import type { NextRequest } from "next/server";
import { DomainError } from "@/server/api-errors";
import { HttpError, handle, json } from "@/server/http";
import { buildMember, findOpenMemberByCode } from "@/server/loyalty";
import { SIGNED_OUT, currentCustomer, currentStaff } from "@/server/session";

/** API-C12. The owning customer or any staff member (SEC-05). Never includes the email. */
export const GET = handle(async (_request: NextRequest, context: RouteContext<"/api/members/[code]">) => {
  const { code } = await context.params;
  const row = code.length <= 100 ? await findOpenMemberByCode(code) : undefined;

  if (await currentStaff()) {
    if (!row) throw new DomainError("MEMBER_NOT_FOUND");
    return json(await buildMember(row));
  }
  const customer = await currentCustomer();
  if (!customer) throw new HttpError(401, SIGNED_OUT);
  // Same answer for "not found" and "someone else's", so codes can't be probed.
  if (!row || row.account_id !== customer.accountId) {
    throw new HttpError(403, "This card belongs to another account.");
  }
  return json(await buildMember(row));
});
