import "server-only";
import { HttpError } from "./http-error";
import { findOpenMemberByAccount } from "./loyalty/members";
import { requireCustomer } from "./session";

export const NOT_YOUR_CARD = "This card belongs to another account.";

/** SEC-05: the Wallet routes check that the card in the URL is the signed-in customer's. */
export async function requireOwnMember(memberId: string) {
  const customer = await requireCustomer();
  const member = await findOpenMemberByAccount(customer.accountId);
  if (!member || member.id !== memberId) throw new HttpError(403, NOT_YOUR_CARD);
  return member;
}
