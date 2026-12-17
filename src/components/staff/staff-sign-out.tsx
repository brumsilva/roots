"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api-client";

export function StaffSignOut() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className="brm-btn brm-btn-secondary brm-btn-md lk"
      style={{ width: "100%" }}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await api("/api/auth/logout", { method: "POST" }).catch(() => undefined);
        router.replace("/staff/login" as Route);
        router.refresh();
      }}
    >
      Sign out
    </button>
  );
}
