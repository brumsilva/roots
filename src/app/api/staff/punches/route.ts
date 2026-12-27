import type { NextRequest } from "next/server";
import { punchFixSchema } from "@/lib/schemas";
import { MANAGERS } from "@/lib/types";
import { handle, json, parseBody } from "@/server/http";
import { fixPunch } from "@/server/operations/clock";
import { requireStaff } from "@/server/session";

/** CLK-API-08: add, change or remove a punch with a reason. A new row each time. Owners and managers. */
export const POST = handle(async (request: NextRequest) => {
  const staff = await requireStaff(MANAGERS);
  const body = await parseBody(request, punchFixSchema);
  await fixPunch({ ...body, managerId: staff.id });
  return json({ ok: true }, { status: 201 });
});
