import type { NextRequest } from "next/server";
import { purchaseSchema } from "@/lib/schemas";
import { handle, idempotencyKey, json, parseBody } from "@/server/http";
import { recordPurchase } from "@/server/loyalty";
import { requireStaff } from "@/server/session";
import { scheduleStampEffects } from "@/server/stamp-effects";

/** API-S4. Only a staff session writes stamps; the QR never does (INV-15). */
export const POST = handle(async (request: NextRequest) => {
  const staff = await requireStaff(["owner", "manager", "barista"]);
  const key = idempotencyKey(request);
  const body = await parseBody(request, purchaseSchema);
  const outcome = await recordPurchase({ ...body, staffId: staff.id, idempotencyKey: key });
  scheduleStampEffects({ memberId: outcome.member.id, replayed: outcome.replayed, changes: outcome.result.programs });
  return json(outcome.result);
});
