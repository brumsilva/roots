import type { NextRequest } from "next/server";
import { memberQuerySchema } from "@/lib/schemas";
import { handle, json, parseQuery } from "@/server/http";
import { staffMemberView } from "@/server/loyalty";
import { requireStaff } from "@/server/session";

/** API-S3. First name and last initial only (INV-13). */
export const GET = handle(async (request: NextRequest) => {
  await requireStaff(["owner", "manager", "barista"]);
  const { code } = parseQuery(request.nextUrl.searchParams, memberQuerySchema);
  return json(await staffMemberView(code));
});
