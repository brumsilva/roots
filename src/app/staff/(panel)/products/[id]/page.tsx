import type { Metadata } from "next";
import { Suspense } from "react";
import { ProductPage } from "@/components/staff/product-page";

export const metadata: Metadata = { title: "Product", robots: { index: false } };

async function Product({ params }: { params: Promise<{ id: string }> }) {
  return <ProductPage id={(await params).id} />;
}

/** PainelProduto. */
export default function ProductRoute(props: PageProps<"/staff/products/[id]">) {
  return (
    <Suspense fallback={null}>
      <Product params={props.params} />
    </Suspense>
  );
}
