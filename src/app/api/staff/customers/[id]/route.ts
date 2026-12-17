import type { NextRequest } from "next/server";
import { uuidSchema } from "@/lib/schemas";
import { MANAGERS } from "@/lib/types";
import { DomainError } from "@/server/api-errors";
import { handle, json } from "@/server/http";
import { customerDetail } from "@/server/loyalty";
import { requireStaff } from "@/server/session";

/** API-S9 */
export const GET = handle(async (_request: NextRequest, context: RouteContext<"/api/staff/customers/[id]">) => {
  await requireStaff(MANAGERS);
  const parsed = uuidSchema.safeParse((await context.params).id);
  if (!parsed.success) throw new DomainError("CUSTOMER_NOT_FOUND");
  return json(await customerDetail(parsed.data));
});
