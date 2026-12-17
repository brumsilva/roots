import { notFound } from "next/navigation";
import { connection } from "next/server";
import { PanelBack, PanelHeader } from "@/components/staff/panel-header";
import { ProductEditor } from "@/components/staff/product-editor";
import { dayMonth } from "@/lib/format";
import { listActivePrograms } from "@/server/loyalty";
import { stockItems } from "@/server/operations/stock";
import { shopPhotos } from "@/server/photos";
import { productBy, recipeFor } from "@/server/products";
import { requireManagerPage } from "@/server/session";

/** PainelProduto for a product id, or a new product when `id` is null. */
export async function ProductPage({ id }: { id: string | null }) {
  await connection();
  await requireManagerPage();
  const product = id ? await productBy("id", id) : null;
  if (id && !product) notFound();
  const [programs, stock, recipe, photos] = await Promise.all([
    listActivePrograms(),
    stockItems(),
    product ? recipeFor(product.id) : Promise.resolve([]),
    shopPhotos(),
  ]);
  const state = !product ? null : !product.onMenu ? "Off the menu." : product.soldOut ? "Sold out." : "On the menu.";
  const changed = product
    ? ` Last changed ${dayMonth(product.updatedAt)}${product.updatedBy ? ` by ${product.updatedBy}` : ""}.`
    : "";
  return (
    <>
      <PanelHeader
        field="var(--peach)"
        top={<PanelBack href="/staff/products">Products</PanelBack>}
        title={product?.name ?? "New product"}
        line={product ? `${state}${changed}` : "It shows in the app once you save it."}
        mascot={{ name: "garcom", width: 216, height: 176, color: "var(--berry-print)" }}
      />
      <ProductEditor
        key={product?.id ?? "new"}
        product={product}
        programs={programs}
        stock={stock}
        recipe={recipe}
        photos={photos}
      />
    </>
  );
}
