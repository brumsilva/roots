"use client";

import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { PanelHeader } from "@/components/staff/panel-header";
import { Button, Chip } from "@/components/ui/bramble";
import { ApiError, NO_ANSWER, api } from "@/lib/api-client";
import type { StaffRole } from "@/lib/types";

export type TeamRow = {
  id: string;
  who: string;
  initials: string;
  colour: string;
  role: StaffRole;
  active: boolean;
  today: string;
  seen: string;
  /** "you" for your own row, "owner" when a manager looks at an owner. */
  lock: "you" | "owner" | null;
};

const ROLE: Record<StaffRole, string> = { owner: "Owner", manager: "Manager", barista: "Barista" };
const first = (who: string) => who.split(" ")[0] ?? who;

function Dialog({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    box.current?.querySelector<HTMLElement>("input, button")?.focus();
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="veu" style={{ position: "fixed" }} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <section
        ref={box}
        className="dlg"
        role="dialog"
        aria-modal="true"
        aria-label={label}
        style={{ color: "var(--ink)" }}
      >
        {children}
      </section>
    </div>
  );
}

/** PainelEquipe's header action, the People table, PtInvite and PtOff. */
export function TeamScreen({ line, rows, side }: { line: string; rows: TeamRow[]; side: ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = useState<"invite" | TeamRow | null>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"barista" | "manager">("barista");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);
  const close = () => {
    setOpen(null);
    setError(null);
  };

  const invite = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter a valid email.");
    setBusy(true);
    try {
      await api("/api/staff/team/invites", { body: { email: email.trim(), role } });
      setDone(`Invite sent to ${email.trim()}.`);
      setEmail("");
      close();
      router.refresh();
    } catch (failure) {
      setError(failure instanceof ApiError && !failure.retryable ? failure.message : NO_ANSWER);
    } finally {
      setBusy(false);
    }
  };

  const access = async (row: TeamRow, active: boolean) => {
    setBusy(true);
    try {
      await api(`/api/staff/team/${row.id}`, { method: "PATCH", body: { active } });
      setDone(active ? `${first(row.who)}’s access is back on.` : `${first(row.who)}’s access is off.`);
      close();
      router.refresh();
    } catch (failure) {
      const message = failure instanceof ApiError && !failure.retryable ? failure.message : NO_ANSWER;
      if (open) setError(message);
      else setDone(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PanelHeader
        field="var(--berry-print)"
        tone="escuro"
        title="Team"
        line={line}
        actions={
          <Button variant="secondary" size="md" onClick={() => setOpen("invite")}>
            Invite someone
          </Button>
        }
        mascot={{ name: "danca", width: 173, height: 176, color: "var(--blush)", motion: "danca" }}
      />
      {done ? (
        <p className="aviso p" role="status">
          <b>{done}</b>
        </p>
      ) : null}
      <div className="duo">
        <section style={{ display: "flex", flexDirection: "column", gap: "14px", minWidth: "0", flex: "3 1 580px" }}>
          <h2 className="tt">People</h2>
          <div className="tw">
            <table className="tb" style={{ minWidth: "640px" }}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: "28%" }}>
                    Name
                  </th>
                  <th scope="col" style={{ width: "16%" }}>
                    Role
                  </th>
                  <th scope="col" style={{ width: "20%" }}>
                    Today
                  </th>
                  <th scope="col" style={{ width: "16%" }}>
                    Last seen
                  </th>
                  <th scope="col" style={{ width: "20%" }}>
                    Access
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <th scope="row">
                      <div
                        style={{ display: "flex", alignItems: "center", gap: "12px", opacity: row.active ? 1 : 0.6 }}
                      >
                        <span className="av" style={{ background: row.colour }} aria-hidden="true">
                          {row.initials}
                        </span>
                        {row.who}
                      </div>
                    </th>
                    <td>{ROLE[row.role]}</td>
                    <td>{row.today}</td>
                    <td className="mu">{row.seen}</td>
                    <td>
                      {row.lock === "you" ? (
                        <span className="mu">You</span>
                      ) : row.lock === "owner" ? (
                        <span className="mu">Owner only</span>
                      ) : row.active ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setOpen(row)}
                          aria-label={`Turn off ${row.who}’s access`}
                        >
                          Turn off
                        </Button>
                      ) : (
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={busy}
                          onClick={() => void access(row, true)}
                          aria-label={`Turn ${row.who}’s access back on`}
                        >
                          Turn on
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        {side}
      </div>
      {open === "invite" ? (
        <Dialog label="Invite someone" onClose={close}>
          <h2 className="tt">Invite someone</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "4px", minWidth: "0" }}>
              <label className="campo">
                Email
                <input
                  className="inp"
                  type="email"
                  placeholder="name@email.com"
                  autoComplete="off"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError(null);
                  }}
                />
              </label>
              {error ? (
                <p className="err" role="alert">
                  {error}
                </p>
              ) : null}
            </div>
            <div className="campo">
              <span>Role</span>
              <div className="ch">
                <Chip tone="neutral" selected={role === "barista"} onToggle={() => setRole("barista")}>
                  Barista
                </Chip>
                <Chip tone="neutral" selected={role === "manager"} onToggle={() => setRole("manager")}>
                  Manager
                </Chip>
              </div>
            </div>
            <p className="sm mu">They get a link by email, good for 7 days, to choose their own password.</p>
          </div>
          <div className="ch">
            <Button variant="primary" size="md" onClick={() => void invite()} disabled={busy}>
              Send invite
            </Button>
            <Button variant="ghost" size="md" onClick={close}>
              Cancel
            </Button>
          </div>
        </Dialog>
      ) : open ? (
        <Dialog label={`Turn off ${first(open.who)}’s access?`} onClose={close}>
          <h2 className="tt">Turn off {first(open.who)}’s access?</h2>
          <p className="p">
            They’re signed out on their next tap and can’t add stamps. Everything they recorded stays in the history.
          </p>
          {error ? (
            <p className="err" role="alert">
              {error}
            </p>
          ) : null}
          <div className="ch">
            <div className="perigo">
              <Button variant="secondary" size="md" onClick={() => void access(open, false)} disabled={busy}>
                Turn off access
              </Button>
            </div>
            <Button variant="secondary" size="md" onClick={close}>
              Keep it on
            </Button>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}
