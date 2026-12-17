import type { NextRequest } from "next/server";
import { promotionPatchSchema, uuidSchema } from "@/lib/schemas";
import { MANAGERS } from "@/lib/types";
import { DomainError } from "@/server/api-errors";
import { handle, json, parseBody } from "@/server/http";
import { setPromotionActive } from "@/server/loyalty";
import { requireStaff } from "@/server/session";

/** API-S12: pause or resume. */
export const PATCH = handle(async (request: NextRequest, context: RouteContext<"/api/staff/promotions/[id]">) => {
  const staff = await requireStaff(MANAGERS);
  const parsed = uuidSchema.safeParse((await context.params).id);
  if (!parsed.success) throw new DomainError("PROMOTION_NOT_FOUND");
  const { active } = await parseBody(request, promotionPatchSchema);
  return json(await setPromotionActive(parsed.data, active, staff.id));
});
