import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { LoyaltyEditor } from "@/components/staff/loyalty-editor";
import { PanelHeader } from "@/components/staff/panel-header";
import { programRules } from "@/server/loyalty";
import { requireManagerPage } from "@/server/session";

export const metadata: Metadata = { title: "Loyalty", robots: { index: false } };

const COUNT = ["No cards", "One card", "Two cards", "Three cards", "Four cards", "Five cards"];

async function Loyalty() {
  await connection();
  const staff = await requireManagerPage();
  const rules = await programRules();
  return (
    <>
      <PanelHeader
        field="var(--berry-print)"
        tone="escuro"
        title="Loyalty"
        line={`${COUNT[rules.length] ?? `${rules.length} cards`} running. Each has its own rule and reward.`}
        mascot={{ name: "zen", width: 188, height: 152, color: "var(--peach)", motion: "flutua" }}
      />
      <LoyaltyEditor rules={rules} canPublish={staff.role === "owner"} />
    </>
  );
}

/** PainelFidelidade with PtPublish. */
export default function LoyaltyPage() {
  return (
    <Suspense fallback={null}>
      <Loyalty />
    </Suspense>
  );
}
