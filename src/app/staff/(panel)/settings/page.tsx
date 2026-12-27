import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PanelHeader } from "@/components/staff/panel-header";
import { ClockSettings } from "@/components/staff/clock-settings";
import { SettingsForm } from "@/components/staff/settings-form";
import { ToastLinks } from "@/components/staff/toast-links";
import { Badge } from "@/components/ui/bramble";
import { plural } from "@/lib/format";
import { shopLocation } from "@/server/operations/clock";
import { connections, locationSummaries, shopSettings } from "@/server/operations/settings";
import { requireOwnerPage } from "@/server/session";

export const metadata: Metadata = { title: "Settings", robots: { index: false } };

async function Settings() {
  await connection();
  await requireOwnerPage();
  const [settings, locations, links, place] = await Promise.all([
    shopSettings(),
    locationSummaries(),
    connections(),
    shopLocation(),
  ]);

  return (
    <>
      <PanelHeader
        field="var(--peach)"
        title="Settings"
        line="The shop, the connections and the limits. Only the owner can change these."
        mascot={{ name: "zen", width: 188, height: 152, color: "var(--berry-print)", motion: "flutua" }}
      />
      <SettingsForm
        initial={settings}
        locations={
          <section style={{ display: "flex", flexDirection: "column", gap: "14px", minWidth: "0" }}>
            <h2 className="tt">Locations</h2>
            <div className="card" style={{ padding: "6px 20px" }}>
              {locations.map((l) => (
                <div key={l.id} className="li">
                  <div style={{ flex: "1" }}>
                    <h3 className="st">{l.name}</h3>
                    <p className="sm mu">
                      {l.people === 1 ? "1 person" : `${l.people} people`}, {plural(l.stockItems, "stock item")}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            <p className="sm mu">
              One shop for now. Customers keep one card for every shop. Stock, team and shifts stay separate.
            </p>
          </section>
        }
        connections={
          <section style={{ display: "flex", flexDirection: "column", gap: "14px", minWidth: "0" }}>
            <h2 className="tt">Connections</h2>
            <div className="card" style={{ padding: "6px 20px" }}>
              {links.map((c) => (
                <div key={c.key} className="li" style={{ padding: "14px 0" }}>
                  <div style={{ flex: "1" }}>
                    <h3 className="st">{c.name}</h3>
                    <p className="sm mu">{c.detail}</p>
                  </div>
                  <Badge tone={c.working ? "peach" : "soft"}>{c.working ? "Working" : "Not set up"}</Badge>
                </div>
              ))}
            </div>
          </section>
        }
      />
      <ClockSettings initial={place} />
      <ToastLinks />
    </>
  );
}

/** PainelAjustes. Owners only; managers are sent to Overview. */
export default function SettingsPage() {
  return (
    <Suspense fallback={null}>
      <Settings />
    </Suspense>
  );
}
