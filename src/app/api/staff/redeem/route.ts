import type { NextRequest } from "next/server";
import { redeemSchema } from "@/lib/schemas";
import { handle, idempotencyKey, json, parseBody } from "@/server/http";
import { recordRedemption } from "@/server/loyalty";
import { requireStaff } from "@/server/session";
import { scheduleStampEffects } from "@/server/stamp-effects";

/** API-S5 */
export const POST = handle(async (request: NextRequest) => {
  const staff = await requireStaff(["owner", "manager", "barista"]);
  const key = idempotencyKey(request);
  const body = await parseBody(request, redeemSchema);
  const outcome = await recordRedemption({ ...body, staffId: staff.id, idempotencyKey: key });
  scheduleStampEffects({ memberId: outcome.member.id, replayed: outcome.replayed });
  return json(outcome.result);
});
