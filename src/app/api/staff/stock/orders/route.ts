import type { NextRequest } from "next/server";
import { stockOrderSchema } from "@/lib/schemas";
import { MANAGERS } from "@/lib/types";
import { handle, json, parseBody } from "@/server/http";
import { orderSuggested } from "@/server/operations/stock";
import { requireStaff } from "@/server/session";

/** PainelEstoque "Mark as ordered". Owners and managers. */
export const POST = handle(async (request: NextRequest) => {
  const staff = await requireStaff(MANAGERS);
  const { items } = await parseBody(request, stockOrderSchema);
  return json({ items: await orderSuggested(items, staff.id) });
});
