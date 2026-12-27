"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/bramble";
import { ApiError, NO_ANSWER, api } from "@/lib/api-client";

type Link = { staffId: string; who: string; role: string; toastEmployeeGuid: string | null };
type Employee = { guid: string; name: string; email: string | null };
type Data = { connected: boolean; employees: Employee[]; links: Link[]; error?: string };

/** Who on the team is which person in Toast POS, so the hours line up (read only on Toast). Owner. */
export function ToastLinks() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api<Data>("/api/staff/toast")
      .then((next) => !cancelled && setData(next))
      .catch((caught: unknown) => !cancelled && setError(caught instanceof ApiError ? caught.message : NO_ANSWER));
    return () => {
      cancelled = true;
    };
  }, []);

  const link = async (staffId: string, employeeGuid: string | null) => {
    setSaving(staffId);
    setError(null);
    try {
      await api("/api/staff/toast/link", { method: "POST", body: { staffId, employeeGuid } });
      setData((current) =>
        current
          ? {
              ...current,
              links: current.links.map((l) =>
                l.staffId === staffId
                  ? { ...l, toastEmployeeGuid: employeeGuid }
                  : l.toastEmployeeGuid === employeeGuid && employeeGuid
                    ? { ...l, toastEmployeeGuid: null }
                    : l,
              ),
            }
          : current,
      );
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : NO_ANSWER);
    } finally {
      setSaving(null);
    }
  };

  return (
    <section style={{ display: "flex", flexDirection: "column", gap: "14px", minWidth: "0" }}>
      <h2 className="tt">Toast POS</h2>
      <div className="card" style={{ padding: "6px 20px" }}>
        {data === null && !error ? (
          <p className="sm mu" style={{ padding: "14px 0" }}>
            Loading…
          </p>
        ) : null}
        {data && !data.connected ? (
          <p className="sm mu" style={{ padding: "14px 0" }}>
            Not set up. In Toast Web, open Integrations, Manage credentials, and make read-only credentials with the
            labor scopes. Add them to the server as TOAST_CLIENT_ID, TOAST_CLIENT_SECRET and TOAST_RESTAURANT_GUID.
            Toast doesn’t take clock-ins from other apps, so the Roots app stays the record and Toast is read to
            compare.
          </p>
        ) : null}
        {data?.connected
          ? data.links.map((l) => (
              <div key={l.staffId} className="li" style={{ padding: "12px 0", gap: "12px" }}>
                <div style={{ flex: "1" }}>
                  <p className="st">{l.who}</p>
                  <p className="sm mu">{l.role.charAt(0).toUpperCase() + l.role.slice(1)}</p>
                </div>
                {l.toastEmployeeGuid ? <Badge tone="peach">Linked</Badge> : null}
                <label className="sr-only" htmlFor={`toast-${l.staffId}`}>
                  Toast employee for {l.who}
                </label>
                <select
                  id={`toast-${l.staffId}`}
                  className="inp"
                  style={{ maxWidth: "260px" }}
                  value={l.toastEmployeeGuid ?? ""}
                  disabled={saving === l.staffId}
                  onChange={(e) => void link(l.staffId, e.target.value || null)}
                >
                  <option value="">Not linked</option>
                  {data.employees.map((e) => (
                    <option key={e.guid} value={e.guid}>
                      {e.name}
                      {e.email ? ` (${e.email})` : ""}
                    </option>
                  ))}
                </select>
              </div>
            ))
          : null}
      </div>
      {error || data?.error ? (
        <p className="aviso sm" role="alert">
          {error ?? data?.error}
        </p>
      ) : null}
    </section>
  );
}
