import { connection } from "next/server";
import type { NextRequest } from "next/server";
import { myPunchesQuerySchema } from "@/lib/schemas";
import { STAFF_ROLES } from "@/lib/types";
import { handle, json, parseQuery } from "@/server/http";
import { myPunches } from "@/server/operations/clock";
import { requireStaff } from "@/server/session";

/**
 * CLK-API-04: the signed-in person's own punches with where they were made (inside, outside,
 * distance), newest first. Without dates: the whole history, for the PDF in the app.
 */
export const GET = handle(async (request: NextRequest) => {
  await connection();
  const staff = await requireStaff(STAFF_ROLES);
  const { from, to } = parseQuery(request.nextUrl.searchParams, myPunchesQuerySchema);
  const punches = await myPunches(
    staff.id,
    from ?? "1970-01-01T00:00:00Z",
    to ?? new Date(Date.now() + 60_000).toISOString(),
  );
  return json({ punches, me: { name: staff.name, role: staff.role } });
});
