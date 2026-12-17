import { connection } from "next/server";
import { Suspense } from "react";
import { PanelMenu } from "@/components/staff/panel-menu";
import { StaffProvider } from "@/components/staff/staff-context";
import { currentLocation } from "@/server/operations/shifts";
import { requireManagerPage } from "@/server/session";

async function PanelGate({ children }: { children: React.ReactNode }) {
  await connection();
  // Baristas go to the counter (spec §5.2); the panel is for owners and managers.
  const staff = await requireManagerPage();
  const location = await currentLocation();
  return (
    <StaffProvider staff={{ id: staff.id, name: staff.name, role: staff.role }}>
      <div className="pag">
        <div className="menu">
          <PanelMenu name={staff.name} role={staff.role} location={location.name} />
        </div>
        <main className="cont">{children}</main>
      </div>
    </StaffProvider>
  );
}

/** design-handoff/source/MenuPainel around every panel page. */
export default function PanelLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="pag" aria-busy="true">
          <div className="menu" />
          <main className="cont" />
        </div>
      }
    >
      <PanelGate>{children}</PanelGate>
    </Suspense>
  );
}
