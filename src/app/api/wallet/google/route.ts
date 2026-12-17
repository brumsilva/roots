import type { NextRequest } from "next/server";
import { walletGoogleSchema } from "@/lib/schemas";
import { HttpError, handle, json, parseBody } from "@/server/http";
import { requireOwnMember } from "@/server/ownership";
import { googleConfigured, loadWalletMember } from "@/server/wallet";

/** API-W3: a save-to-wallet URL, valid for one hour. */
export const POST = handle(async (request: NextRequest) => {
  const { id } = await parseBody(request, walletGoogleSchema);
  await requireOwnMember(id);
  if (!googleConfigured()) {
    throw new HttpError(503, "Google Wallet isn’t set up yet. Show the code on this screen instead.");
  }
  const member = await loadWalletMember(id);
  if (!member) throw new HttpError(404, "We couldn’t find your card. Sign in again.");
  const { googleSaveUrl } = await import("@/server/wallet/google");
  return json({ url: await googleSaveUrl(member) });
});
