import { connection } from "next/server";
import type { NextRequest } from "next/server";
import { periodQuerySchema } from "@/lib/schemas";
import { STAFF_ROLES } from "@/lib/types";
import { handle, json, parseQuery } from "@/server/http";
import { myPunches } from "@/server/operations/clock";
import { requireStaff } from "@/server/session";

/** CLK-API-04: the signed-in person's own punches, without coordinates. */
export const GET = handle(async (request: NextRequest) => {
  await connection();
  const staff = await requireStaff(STAFF_ROLES);
  const { from, to } = parseQuery(request.nextUrl.searchParams, periodQuerySchema);
  return json({ punches: await myPunches(staff.id, from, to) });
});
