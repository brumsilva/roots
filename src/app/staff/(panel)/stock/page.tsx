import type { Metadata, Route } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { PanelHeader } from "@/components/staff/panel-header";
import { StockPanel } from "@/components/staff/stock-panel";
import { whenShort } from "@/lib/format";
import { latestMovements, stockInsights } from "@/server/operations/stock";
import { requireManagerPage } from "@/server/session";

export const metadata: Metadata = { title: "Stock", robots: { index: false } };

const KIND: Record<string, string> = {
  count: "Count",
  delivery: "Delivery",
  waste: "Waste",
  unrecorded: "Used",
  correction: "Correction",
};

async function Stock() {
  await connection();
  await requireManagerPage();
  const now = new Date();
  const [items, latest] = await Promise.all([stockInsights(), latestMovements()]);
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat("en-IE", { weekday: "long", timeZone: "Europe/Dublin" }).format(
      new Date(now.getTime() + i * 86_400_000),
    ),
  );
  return (
    <>
      <PanelHeader
        field="var(--terracotta)"
        title="Stock"
        line="What’s on the shelf, from the counts and deliveries the team records."
        actions={
          <>
            <Link href={"/staff/counter/stock/delivery" as Route} className="brm-btn brm-btn-secondary brm-btn-md lk">
              Log a delivery
            </Link>
            <Link href={"/staff/counter/stock" as Route} className="brm-btn brm-btn-secondary brm-btn-md lk">
              Count now
            </Link>
          </>
        }
        mascot={{ name: "corre", width: 214, height: 176, color: "var(--surface)", motion: "corre" }}
      />
      <div className="duo">
        <StockPanel initial={items} weekdays={weekdays}>
          <section>
            <h2 className="tt">Latest changes</h2>
            {latest.length ? (
              latest.map((m) => (
                <div key={m.id} className="li">
                  <div style={{ flex: "1" }}>
                    <p className="st">{m.item}</p>
                    <p className="sm mu">
                      {KIND[m.kind] ?? m.kind}, {m.who}, {whenShort(m.at, now)}
                    </p>
                  </div>
                  <span className="st num">{m.delta > 0 ? `+${m.delta}` : `−${Math.abs(m.delta)}`}</span>
                </div>
              ))
            ) : (
              <p className="sm mu" style={{ marginTop: "8px" }}>
                Nothing recorded yet. Counts and deliveries from the counter show up here.
              </p>
            )}
          </section>
        </StockPanel>
      </div>
    </>
  );
}

/** PainelEstoque. */
export default function StockPage() {
  return (
    <Suspense fallback={null}>
      <Stock />
    </Suspense>
  );
}
