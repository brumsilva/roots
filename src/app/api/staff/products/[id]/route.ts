import type { NextRequest } from "next/server";
import { productPatchSchema } from "@/lib/schemas";
import { MANAGERS, STAFF_ROLES } from "@/lib/types";
import { DomainError } from "@/server/api-errors";
import { HttpError, handle, json, parseBody } from "@/server/http";
import { expireMenu } from "@/server/menu-cache";
import { productBy, updateProduct } from "@/server/products";
import { requireStaff } from "@/server/session";

export const GET = handle(async (_request: NextRequest, context: RouteContext<"/api/staff/products/[id]">) => {
  await requireStaff(STAFF_ROLES);
  const product = await productBy("id", (await context.params).id);
  if (!product) throw new DomainError("PRODUCT_NOT_FOUND");
  return json(product);
});

/** PainelProduto. A barista may only flip "sold out"; everything else needs a manager. */
export const PATCH = handle(async (request: NextRequest, context: RouteContext<"/api/staff/products/[id]">) => {
  const staff = await requireStaff(STAFF_ROLES);
  const { id } = await context.params;
  const patch = await parseBody(request, productPatchSchema);
  const onlySoldOut = Object.keys(patch).every((key) => key === "soldOut");
  if (!onlySoldOut && !MANAGERS.some((role) => role === staff.role)) {
    throw new HttpError(403, "Only a manager can do this.");
  }
  if (!(await productBy("id", id))) throw new DomainError("PRODUCT_NOT_FOUND");
  const product = await updateProduct(id, patch, staff.id);
  expireMenu();
  return json(product);
});
