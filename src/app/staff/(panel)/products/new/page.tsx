import type { Metadata } from "next";
import { Suspense } from "react";
import { ProductPage } from "@/components/staff/product-page";

export const metadata: Metadata = { title: "New product", robots: { index: false } };

/** PainelProduto, empty. */
export default function NewProductRoute() {
  return (
    <Suspense fallback={null}>
      <ProductPage id={null} />
    </Suspense>
  );
}
