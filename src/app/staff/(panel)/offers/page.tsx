import type { Metadata, Route } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { OffersScreen } from "@/components/staff/offers-screen";
import { PanelHeader } from "@/components/staff/panel-header";
import { dublinDay } from "@/lib/format";
import { weekOf } from "@/lib/offers";
import { listPromotions } from "@/server/loyalty";
import { requireManagerPage } from "@/server/session";

export const metadata: Metadata = { title: "Offers", robots: { index: false } };

async function Offers() {
  await connection();
  await requireManagerPage();
  const now = new Date();
  const offers = await listPromotions();
  return (
    <>
      <PanelHeader
        field="var(--blush)"
        title="Offers"
        line="The whole week on one line, so two offers never clash by accident."
        actions={
          <Link href={"/staff/offers/new" as Route} className="brm-btn brm-btn-primary brm-btn-md lk">
            New offer
          </Link>
        }
        mascot={{ name: "danca", width: 173, height: 176, color: "var(--terracotta)", motion: "danca" }}
      />
      <OffersScreen initial={offers} week={weekOf(now)} today={dublinDay(now)} nowIso={now.toISOString()} />
    </>
  );
}

/** PainelPromocoes. */
export default function OffersPage() {
  return (
    <Suspense fallback={null}>
      <Offers />
    </Suspense>
  );
}
