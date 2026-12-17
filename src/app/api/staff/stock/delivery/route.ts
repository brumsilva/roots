import type { NextRequest } from "next/server";
import { stockDeliverySchema } from "@/lib/schemas";
import { STAFF_ROLES } from "@/lib/types";
import { handle, idempotencyKey, json, parseBody } from "@/server/http";
import { recordDelivery } from "@/server/operations/stock";
import { requireStaff } from "@/server/session";

/** BalcaoEntrega. Any role; the same Idempotency-Key never adds twice. */
export const POST = handle(async (request: NextRequest) => {
  const staff = await requireStaff(STAFF_ROLES);
  const key = idempotencyKey(request);
  const body = await parseBody(request, stockDeliverySchema);
  const { items } = await recordDelivery({ ...body, staffId: staff.id, idempotencyKey: key });
  return json({ items });
});
