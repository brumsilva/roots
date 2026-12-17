"use client";

import { createContext, useContext } from "react";
import type { StaffRole } from "@/lib/types";
import { MANAGERS } from "@/lib/types";

export type StaffInfo = { id: string; name: string | null; role: StaffRole };

const Context = createContext<StaffInfo | null>(null);

export function StaffProvider({ staff, children }: { staff: StaffInfo; children: React.ReactNode }) {
  return <Context.Provider value={staff}>{children}</Context.Provider>;
}

export function useStaff(): StaffInfo & { isManager: boolean; firstName: string } {
  const staff = useContext(Context);
  if (!staff) throw new Error("useStaff must be used inside <StaffProvider>");
  return {
    ...staff,
    isManager: (MANAGERS as readonly StaffRole[]).includes(staff.role),
    firstName: staff.name?.trim().split(/\s+/)[0] ?? "Team",
  };
}
