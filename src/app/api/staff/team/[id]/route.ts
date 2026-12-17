import type { NextRequest } from "next/server";
import { staffAccessSchema, uuidSchema } from "@/lib/schemas";
import { MANAGERS } from "@/lib/types";
import { DomainError } from "@/server/api-errors";
import { handle, json, parseBody } from "@/server/http";
import { setStaffAccess } from "@/server/operations/team";
import { requireStaff } from "@/server/session";

/** PtOff: turn access off (or back on). Managers never change an owner; the last owner stays. */
export const PATCH = handle(async (request: NextRequest, context: RouteContext<"/api/staff/team/[id]">) => {
  const staff = await requireStaff(MANAGERS);
  const parsed = uuidSchema.safeParse((await context.params).id);
  if (!parsed.success) throw new DomainError("STAFF_NOT_FOUND");
  const { active } = await parseBody(request, staffAccessSchema);
  await setStaffAccess({ staffId: parsed.data, active, actor: staff });
  return json({ ok: true });
});
