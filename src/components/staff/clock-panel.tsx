"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { Badge, Button, Chip } from "@/components/ui/bramble";
import { ApiError, NO_ANSWER, api } from "@/lib/api-client";
import type { PunchKind, Session } from "@/lib/clock";
import type { StaffRole } from "@/lib/types";

// The time clock in PainelEquipe (docs/clock-in-requirements.md, CLK-RF-50 to 53): who is in,
// this week's hours with their alerts, the CSV for payroll and a manager's fixes.

export type WhoIsInRow = {
  staffId: string;
  who: string;
  role: StaffRole;
  state: "working" | "break" | "late" | "off";
  since: string | null;
  geofence: "inside" | "outside" | "unknown" | null;
  distanceM: number | null;
};

type Sheet = Session & {
  who: string;
  role: StaffRole;
  shift: { startsAt: string; endsAt: string } | null;
  late: boolean;
  toastMinutes: number | null;
};

const TZ = "Europe/Dublin";
// Only numeric parts come from Intl: the server's and the browser's ICU word dates differently
// ("p.m.", "Sept"), which would break hydration. Names are fixed, en-IE.
const NUMBERS = new Intl.DateTimeFormat("en-GB", {
  timeZone: TZ,
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hourCycle: "h23",
  weekday: "short",
});
const WEEKDAYS: Record<string, string> = {
  Mon: "Mon",
  Tue: "Tue",
  Wed: "Wed",
  Thu: "Thu",
  Fri: "Fri",
  Sat: "Sat",
  Sun: "Sun",
};
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function partsOf(date: Date) {
  const parts = NUMBERS.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    weekday: WEEKDAYS[get("weekday").slice(0, 3)] ?? "",
    day: Number(get("day")),
    month: Number(get("month")),
    hour: Number(get("hour")),
    minute: get("minute"),
  };
}
/** "3:21pm", "7am". */
const at = (iso: string | null) => {
  if (!iso) return "–";
  const { hour, minute } = partsOf(new Date(iso));
  return `${hour % 12 || 12}${minute === "00" ? "" : `:${minute}`}${hour < 12 ? "am" : "pm"}`;
};
/** "Tue 23 Dec". */
const day = {
  format: (date: Date) => {
    const p = partsOf(date);
    return `${p.weekday} ${p.day} ${MONTHS[p.month - 1] ?? ""}`;
  },
};
const hours = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${m} min`;
};
const KIND: Record<PunchKind, string> = {
  clock_in: "Clock in",
  break_start: "Break start",
  break_end: "Break end",
  clock_out: "Clock out",
};

/** Monday 00:00 in Dublin of the week `offset` weeks from now, as an instant. */
function weekStart(offset: number): Date {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const dow = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(get("weekday"));
  const monday = new Date(`${get("year")}-${get("month")}-${get("day")}T00:00:00Z`);
  monday.setUTCDate(monday.getUTCDate() - dow + offset * 7);
  return new Date(fromLocalInput(`${monday.toISOString().slice(0, 10)}T00:00`));
}

/** A datetime-local value ("2026-12-23T14:05") in Dublin time, and back. */
function toLocalInput(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}
function fromLocalInput(value: string): string {
  const guess = new Date(`${value}:00Z`);
  const dublin = new Date(guess.toLocaleString("en-US", { timeZone: TZ }));
  const utc = new Date(guess.toLocaleString("en-US", { timeZone: "UTC" }));
  return new Date(guess.getTime() - (dublin.getTime() - utc.getTime())).toISOString();
}

function Dialog({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    box.current?.querySelector<HTMLElement>("input, select, button")?.focus();
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="veu" style={{ position: "fixed" }} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <section ref={box} className="dlg" role="dialog" aria-modal="true" aria-label={label}>
        {children}
      </section>
    </div>
  );
}

function alerts(s: Sheet): string[] {
  return [
    s.flags.open && "Still in",
    s.flags.missedBreak && "No break after 4½ h",
    s.flags.outside && "Away from the shop",
    s.flags.noLocation && "No location",
    s.flags.offline && "Offline",
    s.flags.auto && "Clocked out automatically",
    s.flags.edited && "Fixed",
    s.late && "Late",
    !s.shiftId && "Not on the rota",
  ].filter((a): a is string => Boolean(a));
}

export function ClockPanel({ whoIsIn, people }: { whoIsIn: WhoIsInRow[]; people: { id: string; who: string }[] }) {
  const [offset, setOffset] = useState(0);
  const [sheets, setSheets] = useState<Sheet[] | null>(null);
  const [toast, setToast] = useState<"off" | "on" | "error">("off");
  const [error, setError] = useState<string | null>(null);
  const [fixing, setFixing] = useState<Sheet | "add" | null>(null);
  const from = weekStart(offset);
  const to = new Date(from.getTime() + 7 * 86_400_000);
  const query = `from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`;

  // Bumped after a fix, to read the week again.
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let cancelled = false;
    api<{ sessions: Sheet[]; toast: "off" | "on" | "error" }>(`/api/staff/timesheets?${query}`)
      .then((data) => {
        if (cancelled) return;
        setSheets(data.sessions);
        setToast(data.toast);
        setError(null);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof ApiError ? caught.message : NO_ANSWER);
      });
    return () => {
      cancelled = true;
    };
  }, [query, version]);

  const total = (sheets ?? []).reduce((sum, s) => sum + s.workedMinutes, 0);
  const lastDay = new Date(to.getTime() - 1);

  return (
    <section style={{ display: "flex", flexDirection: "column", gap: "14px", minWidth: "0" }}>
      <h2 className="tt">Time clock</h2>
      <div className="card" style={{ padding: "6px 20px" }}>
        <h3 className="st" style={{ padding: "14px 0 4px" }}>
          Who’s in now
        </h3>
        {whoIsIn.length === 0 ? (
          <p className="sm mu" style={{ padding: "8px 0 14px" }}>
            Nobody is clocked in.
          </p>
        ) : (
          whoIsIn.map((p) => (
            <div key={p.staffId} className="li" style={{ padding: "12px 0" }}>
              <div style={{ flex: "1" }}>
                <p className="st">{p.who}</p>
                <p className="sm mu">
                  {p.state === "working"
                    ? `Working since ${at(p.since)}`
                    : p.state === "break"
                      ? `On a break since ${at(p.since)}`
                      : `Late: shift started ${at(p.since)}`}
                  {p.geofence === "inside" ? ", at the shop" : ""}
                  {p.geofence === "outside" ? `, ${p.distanceM ?? "?"} m from the shop` : ""}
                </p>
              </div>
              {p.geofence === "outside" ? <Badge tone="blush">Away</Badge> : null}
              {p.state === "late" ? <Badge tone="soft">Late</Badge> : null}
            </div>
          ))
        )}
      </div>

      <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
        <Button size="sm" onClick={() => setOffset((o) => o - 1)} aria-label="Previous week">
          ‹
        </Button>
        <p className="st num" style={{ minWidth: "180px", textAlign: "center" }}>
          {day.format(from)} to {day.format(lastDay)}
        </p>
        <Button size="sm" onClick={() => setOffset((o) => o + 1)} aria-label="Next week" disabled={offset >= 0}>
          ›
        </Button>
        <Chip selected={offset === 0} onClick={() => setOffset(0)}>
          This week
        </Chip>
        <span style={{ flex: "1" }} />
        <Button size="sm" onClick={() => setFixing("add")}>
          Add a punch
        </Button>
        <a className="brm-btn brm-btn-secondary brm-btn-sm lk" href={`/api/staff/timesheets/csv?${query}`} download>
          Download CSV
        </a>
      </div>
      {error ? (
        <p className="aviso sm" role="alert">
          {error}
        </p>
      ) : null}
      <div className="tw">
        <table className="tb" style={{ minWidth: "860px" }}>
          <thead>
            <tr>
              <th scope="col">Person</th>
              <th scope="col">Day</th>
              <th scope="col">In</th>
              <th scope="col">Out</th>
              <th scope="col">Breaks</th>
              <th scope="col">Worked</th>
              {toast === "on" ? <th scope="col">Toast POS</th> : null}
              <th scope="col">Alerts</th>
              <th scope="col">
                <span className="sr-only">Fix</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {sheets === null ? (
              <tr>
                <td colSpan={toast === "on" ? 9 : 8} className="mu">
                  Loading…
                </td>
              </tr>
            ) : sheets.length === 0 ? (
              <tr>
                <td colSpan={toast === "on" ? 9 : 8} className="mu">
                  Nobody clocked in this week.
                </td>
              </tr>
            ) : (
              sheets.map((s) => (
                <tr key={`${s.staffId}-${s.clockIn}`}>
                  <th scope="row">{s.who}</th>
                  <td>{day.format(new Date(s.clockIn))}</td>
                  <td className="num">{at(s.clockIn)}</td>
                  <td className="num">{at(s.clockOut)}</td>
                  <td className="num">{s.breakMinutes ? `${s.breakMinutes} min` : "–"}</td>
                  <td className="num">{hours(s.workedMinutes)}</td>
                  {toast === "on" ? (
                    <td className="num">{s.toastMinutes === null ? "–" : hours(s.toastMinutes)}</td>
                  ) : null}
                  <td>
                    <span style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                      {alerts(s).map((a) => (
                        <Badge key={a} tone={a === "Fixed" || a === "Not on the rota" ? "soft" : "blush"}>
                          {a}
                        </Badge>
                      ))}
                    </span>
                  </td>
                  <td>
                    <Button size="sm" variant="ghost" onClick={() => setFixing(s)}>
                      Fix
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <p className="sm mu">
        {hours(total)} worked this week. Breaks are unpaid and left out. A tap away from the shop is recorded and
        flagged here; nothing is blocked.
        {toast === "on" ? " Toast POS shows the hours clocked on the till that day, to compare." : ""}
        {toast === "error" ? " Toast didn’t answer, so its column is hidden for now." : ""}
      </p>
      {fixing ? (
        <FixDialog
          sheet={fixing === "add" ? null : fixing}
          people={people}
          onClose={() => setFixing(null)}
          onSaved={() => {
            setFixing(null);
            setVersion((v) => v + 1);
          }}
        />
      ) : null}
    </section>
  );
}

function FixDialog({
  sheet,
  people,
  onClose,
  onSaved,
}: {
  sheet: Sheet | null;
  people: { id: string; who: string }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [punchId, setPunchId] = useState<string>(sheet?.punches[0]?.id ?? "");
  const [action, setAction] = useState<"add" | "change" | "remove">(sheet ? "change" : "add");
  const [staffId, setStaffId] = useState(sheet?.staffId ?? people[0]?.id ?? "");
  const [kind, setKind] = useState<PunchKind>("clock_out");
  const punch = sheet?.punches.find((p) => p.id === punchId);
  const [when, setWhen] = useState(toLocalInput(punch?.at ?? new Date().toISOString()));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const body =
        action === "add"
          ? { action, staffId, kind, at: fromLocalInput(when), reason }
          : action === "change"
            ? { action, punchId, at: fromLocalInput(when), reason }
            : { action, punchId, reason };
      await api("/api/staff/punches", { method: "POST", body });
      onSaved();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof ApiError ? caught.message : NO_ANSWER);
    }
  };

  return (
    <Dialog label="Fix the clock" onClose={onClose}>
      <h2 className="dm" style={{ fontSize: "32px" }}>
        {sheet ? `Fix ${sheet.who}’s day` : "Add a punch"}
      </h2>
      <p className="sm mu">The original stays in the history. Your name and the reason go in the team log.</p>
      {sheet ? (
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          {(["change", "remove", "add"] as const).map((a) => (
            <Chip key={a} selected={action === a} onClick={() => setAction(a)}>
              {a === "change" ? "Change a time" : a === "remove" ? "Remove a punch" : "Add a punch"}
            </Chip>
          ))}
        </div>
      ) : null}
      {action !== "add" && sheet ? (
        <label className="campo">
          Which punch
          <select
            className="inp"
            value={punchId}
            onChange={(e) => {
              setPunchId(e.target.value);
              const next = sheet.punches.find((p) => p.id === e.target.value);
              if (next) setWhen(toLocalInput(next.at));
            }}
          >
            {sheet.punches.map((p) => (
              <option key={p.id} value={p.id}>
                {KIND[p.kind]}, {at(p.at)}
                {p.geofence === "outside" ? ` (${p.distanceM ?? "?"} m away)` : ""}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {action === "add" ? (
        <>
          <label className="campo">
            Who
            <select className="inp" value={staffId} onChange={(e) => setStaffId(e.target.value)}>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.who}
                </option>
              ))}
            </select>
          </label>
          <label className="campo">
            What
            <select className="inp" value={kind} onChange={(e) => setKind(e.target.value as PunchKind)}>
              {(Object.keys(KIND) as PunchKind[]).map((k) => (
                <option key={k} value={k}>
                  {KIND[k]}
                </option>
              ))}
            </select>
          </label>
        </>
      ) : null}
      {action !== "remove" ? (
        <label className="campo">
          When (Dublin time)
          <input className="inp" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        </label>
      ) : null}
      <label className="campo">
        Why
        <input
          className="inp"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Forgot to clock out, checked the till"
          maxLength={200}
        />
      </label>
      {error ? (
        <p className="aviso sm" role="alert">
          {error}
        </p>
      ) : null}
      <div style={{ display: "flex", gap: "12px", justifyContent: "flex-end" }}>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="primary" onClick={save} disabled={busy || reason.trim().length < 3} aria-busy={busy}>
          {reason.trim().length < 3 ? "Add a reason to save" : "Save the fix"}
        </Button>
      </div>
    </Dialog>
  );
}
