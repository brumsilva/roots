import type { NextRequest } from "next/server";
import { adjustSchema } from "@/lib/schemas";
import { MANAGERS } from "@/lib/types";
import { handle, idempotencyKey, json, parseBody } from "@/server/http";
import { recordAdjustment } from "@/server/loyalty";
import { requireStaff } from "@/server/session";
import { scheduleStampEffects } from "@/server/stamp-effects";

/** API-S6. Owners and managers only, checked here and not just in the UI. */
export const POST = handle(async (request: NextRequest) => {
  const staff = await requireStaff(MANAGERS);
  const key = idempotencyKey(request);
  const body = await parseBody(request, adjustSchema);
  const outcome = await recordAdjustment({ ...body, staffId: staff.id, idempotencyKey: key });
  scheduleStampEffects({ memberId: outcome.member.id, replayed: outcome.replayed });
  return json(outcome.result);
});
