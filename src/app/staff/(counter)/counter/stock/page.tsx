import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { CounterStock } from "@/components/staff/counter-stock";
import { stockItems } from "@/server/operations/stock";

export const metadata: Metadata = { title: "Stock count", robots: { index: false } };

async function Stock() {
  await connection();
  return <CounterStock items={await stockItems()} />;
}

/** BalcaoEstoque. The counter layout already checked the session. */
export default function StockPage() {
  return (
    <Suspense fallback={<div className="tela" aria-busy="true" />}>
      <Stock />
    </Suspense>
  );
}
