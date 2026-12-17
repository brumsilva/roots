import type { Metadata, Route } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { PanelHeader } from "@/components/staff/panel-header";
import { ProductsScreen } from "@/components/staff/products-screen";
import { listActivePrograms } from "@/server/loyalty";
import { allProducts, recipeSummaries } from "@/server/products";
import { requireManagerPage } from "@/server/session";

export const metadata: Metadata = { title: "Products", robots: { index: false } };

async function Products() {
  await connection();
  await requireManagerPage();
  const [products, programs, recipes] = await Promise.all([allProducts(), listActivePrograms(), recipeSummaries()]);
  return (
    <>
      <PanelHeader
        field="var(--peach)"
        title="Products"
        line="What’s on the menu in the app, what it costs and what it uses from stock."
        actions={
          <Link href={"/staff/products/new" as Route} className="brm-btn brm-btn-primary brm-btn-md lk">
            New product
          </Link>
        }
        mascot={{ name: "garcom", width: 216, height: 176, color: "var(--berry-print)" }}
      />
      <ProductsScreen
        initial={products}
        programNames={Object.fromEntries(programs.map((p) => [p.id, p.name]))}
        recipes={Object.fromEntries(recipes)}
      />
    </>
  );
}

/** PainelProdutos. */
export default function ProductsPage() {
  return (
    <Suspense fallback={null}>
      <Products />
    </Suspense>
  );
}
