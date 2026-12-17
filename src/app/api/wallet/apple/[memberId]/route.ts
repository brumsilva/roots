import type { NextRequest } from "next/server";
import { HttpError, handle, json } from "@/server/http";
import { requireOwnMember } from "@/server/ownership";
import { appleConfigured, loadWalletMember, passEntryConfigured } from "@/server/wallet";

export const WALLET_OFF = "Apple Wallet isn’t set up yet. Show the code on this screen instead.";

/** API-W2. PassEntry returns a hosted URL; otherwise the signed .pkpass. */
export const GET = handle(async (request: NextRequest, context: RouteContext<"/api/wallet/apple/[memberId]">) => {
  const { memberId } = await context.params;
  await requireOwnMember(memberId);
  const member = await loadWalletMember(memberId);
  if (!member) throw new HttpError(404, "We couldn’t find your card. Sign in again.");

  if (appleConfigured()) {
    const { buildApplePass } = await import("@/server/wallet/apple-pass");
    const pass = await buildApplePass(member);
    return new Response(new Uint8Array(pass), {
      headers: {
        "Content-Type": "application/vnd.apple.pkpass",
        "Content-Disposition": 'attachment; filename="roots.pkpass"',
        "Cache-Control": "no-store",
      },
    });
  }
  if (passEntryConfigured()) {
    const { passEntryUrl } = await import("@/server/wallet/passentry");
    const url = await passEntryUrl(member);
    if (request.headers.get("accept")?.includes("application/json")) return json({ url });
    return new Response(null, { status: 303, headers: { Location: url, "Cache-Control": "no-store" } });
  }
  throw new HttpError(503, WALLET_OFF);
});
