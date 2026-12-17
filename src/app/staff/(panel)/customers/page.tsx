import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { CustomersScreen } from "@/components/staff/customers-screen";
import { PanelHeader } from "@/components/staff/panel-header";
import { listCustomers } from "@/server/loyalty";
import { customerCount } from "@/server/operations/overview";
import { requireManagerPage } from "@/server/session";

export const metadata: Metadata = { title: "Customers", robots: { index: false } };

async function Customers() {
  await connection();
  await requireManagerPage();
  const [list, count] = await Promise.all([listCustomers("all", undefined), customerCount()]);
  return (
    <>
      <PanelHeader
        field="var(--peach)"
        title="Customers"
        line={`${count} card${count === 1 ? "" : "s"}. Find someone, or see who’s drifting away.`}
        mascot={{ name: "walk", width: 199, height: 176, color: "var(--berry-print)" }}
      />
      <CustomersScreen initial={list} />
    </>
  );
}

/** PainelClientes. */
export default function CustomersPage() {
  return (
    <Suspense fallback={null}>
      <Customers />
    </Suspense>
  );
}
