import { type NextRequest, connection } from "next/server";
import QRCode from "qrcode";
import { DomainError } from "@/server/api-errors";
import { handle } from "@/server/http";
import { findOpenMemberByCode } from "@/server/loyalty";

/** API-C13. The QR only identifies the card; it never grants stamps (INV-15). */
export const GET = handle(async (_request: NextRequest, context: RouteContext<"/api/members/[code]/qr">) => {
  await connection();
  const { code } = await context.params;
  if (code.length > 100 || !(await findOpenMemberByCode(code))) throw new DomainError("MEMBER_NOT_FOUND");
  const png = await QRCode.toBuffer(code, {
    type: "png",
    width: 460,
    margin: 2,
    errorCorrectionLevel: "M",
    color: { dark: "#282627", light: "#ffffff" },
  });
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png", "Cache-Control": "private, no-store" },
  });
});
