import { connection } from "next/server";
import type { NextRequest } from "next/server";
import { punchSchema } from "@/lib/schemas";
import { STAFF_ROLES } from "@/lib/types";
import { HttpError, handle, idempotencyKey, json, parseBody } from "@/server/http";
import { clockStatus, punch } from "@/server/operations/clock";
import { requireStaff } from "@/server/session";

/** CLK-API-01: where the signed-in person stands, today's shift and who is on it. Any role. */
export const GET = handle(async () => {
  await connection();
  const staff = await requireStaff(STAFF_ROLES);
  return json(await clockStatus(staff.id));
});

/** CLK-API-02: clock in, start or end a break, clock out. Managers and baristas; one key per tap (WEB-05). */
export const POST = handle(async (request: NextRequest) => {
  const staff = await requireStaff(STAFF_ROLES);
  // The time clock is for the people on the rota: managers and baristas. Owners don't clock in.
  if (staff.role === "owner") throw new HttpError(403, "Owners don’t use the time clock.");
  const key = idempotencyKey(request);
  const body = await parseBody(request, punchSchema);
  return json(await punch({ ...body, staffId: staff.id, idempotencyKey: key ?? null }));
});
