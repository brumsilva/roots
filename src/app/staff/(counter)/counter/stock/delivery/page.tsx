import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { CounterDelivery } from "@/components/staff/counter-stock";
import { stockItems } from "@/server/operations/stock";

export const metadata: Metadata = { title: "Log a delivery", robots: { index: false } };

async function Delivery() {
  await connection();
  return <CounterDelivery items={await stockItems()} />;
}

/** BalcaoEntrega. */
export default function DeliveryPage() {
  return (
    <Suspense fallback={<div className="tela" aria-busy="true" />}>
      <Delivery />
    </Suspense>
  );
}
