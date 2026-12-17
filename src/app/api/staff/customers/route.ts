import type { NextRequest } from "next/server";
import { customersQuerySchema } from "@/lib/schemas";
import { MANAGERS } from "@/lib/types";
import { handle, json, parseQuery } from "@/server/http";
import { listCustomers } from "@/server/loyalty";
import { requireStaff } from "@/server/session";

/** API-S8 */
export const GET = handle(async (request: NextRequest) => {
  await requireStaff(MANAGERS);
  const { filter, q } = parseQuery(request.nextUrl.searchParams, customersQuerySchema);
  return json({ customers: await listCustomers(filter, q) });
});
