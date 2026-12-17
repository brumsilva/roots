import type { NextRequest } from "next/server";
import { loadWalletMember } from "@/server/wallet";
import { authorisePass } from "@/server/wallet/apple-web-service";

/** API-W6: the current .pkpass. */
export async function GET(request: NextRequest, context: RouteContext<"/api/apple/v1/passes/[passType]/[serial]">) {
  const { passType, serial } = await context.params;
  if (!(await authorisePass(passType, serial, request.headers.get("authorization")))) {
    return new Response(null, { status: 401 });
  }
  const member = await loadWalletMember(serial);
  if (!member) return new Response(null, { status: 404 });
  const { buildApplePass } = await import("@/server/wallet/apple-pass");
  const pass = await buildApplePass(member);
  return new Response(new Uint8Array(pass), {
    headers: {
      "Content-Type": "application/vnd.apple.pkpass",
      "Last-Modified": new Date().toUTCString(),
      "Cache-Control": "no-store",
    },
  });
}
