import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { OfferForm } from "@/components/staff/offer-form";
import { PanelBack, PanelHeader } from "@/components/staff/panel-header";
import { listActivePrograms } from "@/server/loyalty";
import { currentLocation } from "@/server/operations/shifts";
import { requireManagerPage } from "@/server/session";

export const metadata: Metadata = { title: "New offer", robots: { index: false } };

async function NewOffer() {
  await connection();
  await requireManagerPage();
  const [programs, location] = await Promise.all([listActivePrograms(), currentLocation()]);
  return (
    <>
      <PanelHeader
        field="var(--blush)"
        top={<PanelBack href="/staff/offers">Offers</PanelBack>}
        title="New offer"
        line="It shows in the app while it’s running."
        mascot={{ name: "danca", width: 173, height: 176, color: "var(--terracotta)", motion: "danca" }}
      />
      <OfferForm programs={programs} opensAt={location.opensAt} closesAt={location.closesAt} />
    </>
  );
}

/** PainelPromocao. */
export default function NewOfferPage() {
  return (
    <Suspense fallback={null}>
      <NewOffer />
    </Suspense>
  );
}
