import type { NextRequest } from "next/server";
import { stockCountSchema } from "@/lib/schemas";
import { STAFF_ROLES } from "@/lib/types";
import { handle, idempotencyKey, json, parseBody } from "@/server/http";
import { recordCount } from "@/server/operations/stock";
import { expireMenu } from "@/server/menu-cache";
import { requireStaff } from "@/server/session";

/** BalcaoEstoque. Any role counts; the same Idempotency-Key never counts twice. */
export const POST = handle(async (request: NextRequest) => {
  const staff = await requireStaff(STAFF_ROLES);
  const key = idempotencyKey(request);
  const body = await parseBody(request, stockCountSchema);
  const { items, menuChanged } = await recordCount({ ...body, staffId: staff.id, idempotencyKey: key });
  if (menuChanged) expireMenu();
  return json({ items });
});
