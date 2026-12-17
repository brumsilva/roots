import type { NextRequest } from "next/server";
import { programRuleSchema } from "@/lib/schemas";
import { handle, json, parseBody } from "@/server/http";
import { publishProgramRule } from "@/server/loyalty";
import { requireStaff } from "@/server/session";

/** PtPublish. Owners only (04-regras-e-api.md, Papéis). */
export const PUT = handle(async (request: NextRequest, context: RouteContext<"/api/staff/programs/[id]">) => {
  const staff = await requireStaff(["owner"]);
  const body = await parseBody(request, programRuleSchema);
  const rule = await publishProgramRule((await context.params).id, body, staff.id);
  return json(rule);
});
