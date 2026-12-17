import type { NextRequest } from "next/server";
import { productSchema } from "@/lib/schemas";
import { MANAGERS, STAFF_ROLES } from "@/lib/types";
import { handle, json, parseBody } from "@/server/http";
import { expireMenu } from "@/server/menu-cache";
import { allProducts, createProduct } from "@/server/products";
import { requireStaff } from "@/server/session";

/** PainelProdutos. Everyone on the team can see the list; the counter marks things sold out. */
export const GET = handle(async () => {
  await requireStaff(STAFF_ROLES);
  return json({ products: await allProducts() });
});

/** Products, prices and offers: owner and manager (04-regras-e-api.md, Papéis). */
export const POST = handle(async (request: NextRequest) => {
  const staff = await requireStaff(MANAGERS);
  const body = await parseBody(request, productSchema);
  const product = await createProduct(body, staff.id);
  expireMenu();
  return json(product, { status: 201 });
});
