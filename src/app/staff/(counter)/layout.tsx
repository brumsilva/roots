import { Suspense } from "react";
import { StaffProvider } from "@/components/staff/staff-context";
import { requireStaffPage } from "@/server/session";

async function CounterGate({ children }: { children: React.ReactNode }) {
  const staff = await requireStaffPage();
  return <StaffProvider staff={{ id: staff.id, name: staff.name, role: staff.role }}>{children}</StaffProvider>;
}

/** The counter, on the team's phone: any staff role (spec §5.2). */
export default function CounterLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="tela" style={{ background: "var(--ink)" }} aria-busy="true" />}>
      <CounterGate>{children}</CounterGate>
    </Suspense>
  );
}
