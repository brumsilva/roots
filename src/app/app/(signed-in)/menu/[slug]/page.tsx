import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ProductScreen } from "@/components/customer/product-screen";
import { cachedMenu } from "@/server/menu-cache";

export async function generateMetadata({ params }: PageProps<"/app/menu/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  await connection();
  const product = (await cachedMenu()).find((item) => item.slug === slug);
  return { title: product?.name ?? "Menu" };
}

async function Product({ params }: { params: PageProps<"/app/menu/[slug]">["params"] }) {
  const { slug } = await params;
  await connection();
  const product = (await cachedMenu()).find((item) => item.slug === slug);
  if (!product) notFound();
  return <ProductScreen product={product} />;
}

export default function ProductPage({ params }: PageProps<"/app/menu/[slug]">) {
  return (
    <Suspense fallback={<div className="tela cli" aria-busy="true" />}>
      <Product params={params} />
    </Suspense>
  );
}
