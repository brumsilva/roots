import { connection } from "next/server";
import type { NextRequest } from "next/server";
import { periodQuerySchema } from "@/lib/schemas";
import { STAFF_ROLES } from "@/lib/types";
import { handle, json, parseQuery } from "@/server/http";
import { myShifts } from "@/server/operations/clock";
import { requireStaff } from "@/server/session";

/** CLK-API-03: the signed-in person's shifts with who overlaps. Only their own. */
export const GET = handle(async (request: NextRequest) => {
  await connection();
  const staff = await requireStaff(STAFF_ROLES);
  const { from, to } = parseQuery(request.nextUrl.searchParams, periodQuerySchema);
  return json({ shifts: await myShifts(staff.id, from, to) });
});
