import type { NextRequest } from "next/server";
import { promotionCreateSchema } from "@/lib/schemas";
import { MANAGERS } from "@/lib/types";
import { handle, json, parseBody } from "@/server/http";
import { createPromotion, listPromotions } from "@/server/loyalty";
import { requireStaff } from "@/server/session";

/** API-S10 */
export const GET = handle(async () => {
  await requireStaff(["owner", "manager", "barista"]);
  return json({ promotions: await listPromotions() });
});

/** API-S11 */
export const POST = handle(async (request: NextRequest) => {
  const staff = await requireStaff(MANAGERS);
  const body = await parseBody(request, promotionCreateSchema);
  return json(await createPromotion(body, staff.id), { status: 201 });
});
