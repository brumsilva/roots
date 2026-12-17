import { connection } from "next/server";
import { STAFF_ROLES } from "@/lib/types";
import { handle, json } from "@/server/http";
import { stockItems } from "@/server/operations/stock";
import { requireStaff } from "@/server/session";

/** BalcaoEstoque and PainelEstoque: levels are the sum of movements. */
export const GET = handle(async () => {
  await connection();
  await requireStaff(STAFF_ROLES);
  return json({ items: await stockItems() });
});
