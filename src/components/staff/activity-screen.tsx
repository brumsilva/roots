"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button, Chip } from "@/components/ui/bramble";
import { ApiError, NO_ANSWER, api } from "@/lib/api-client";
import type { LogArea, LogEntry } from "@/server/operations/team-log";

const FILTERS: { key: LogArea | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "stamps", label: "Stamps" },
  { key: "stock", label: "Stock" },
  { key: "messages", label: "Messages" },
  { key: "team", label: "Team" },
];
const REPEATS = [
  { value: "once", label: "Just once" },
  { value: "opening", label: "Every opening" },
  { value: "closing", label: "Every closing" },
  { value: "weekly", label: "Every week" },
];

/** The log table with its filter, and PtTask. Times come formatted from the server. */
export function ActivityLog({ entries }: { entries: (LogEntry & { time: string })[] }) {
  const [filter, setFilter] = useState<LogArea | "all">("all");
  const rows = entries.filter((e) => filter === "all" || e.area === filter);
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <div className="topo">
        <h2 className="tt">Log</h2>
        <div className="ch" role="group" aria-label="Filter the log">
          {FILTERS.map((f) => (
            <Chip key={f.key} tone="neutral" selected={filter === f.key} onToggle={() => setFilter(f.key)}>
              {f.label}
            </Chip>
          ))}
        </div>
      </div>
      {rows.length ? (
        <div className="tw">
          <table className="tb" style={{ minWidth: "640px" }}>
            <thead>
              <tr>
                <th scope="col" style={{ width: "10%" }}>
                  Time
                </th>
                <th scope="col" style={{ width: "16%" }}>
                  Who
                </th>
                <th scope="col" style={{ width: "40%" }}>
                  What
                </th>
                <th scope="col" style={{ width: "34%" }}>
                  Detail
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((entry) => (
                <tr key={entry.id}>
                  <td className="num">{entry.time}</td>
                  <td>{entry.who}</td>
                  <th scope="row">{entry.action}</th>
                  <td className="mu">{entry.detail ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="p mu">Nothing here yet.</p>
      )}
      <p className="sm mu">Nobody can edit or delete the log. A mistake is fixed with a new line.</p>
    </section>
  );
}

export function NewTask({ people }: { people: { id: string; who: string }[] }) {
  const router = useRouter();
  const [mode, setMode] = useState<"task" | "note" | null>(null);
  const [title, setTitle] = useState("");
  const [assignee, setAssignee] = useState("");
  const [repeat, setRepeat] = useState("once");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialog = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!mode) return;
    dialog.current?.querySelector<HTMLElement>("input")?.focus();
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setMode(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode]);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      await api("/api/staff/tasks", {
        body:
          mode === "note"
            ? { kind: "note", title: title.trim() }
            : { kind: "task", title: title.trim(), repeat, assigneeId: assignee || null },
      });
      setMode(null);
      setTitle("");
      router.refresh();
    } catch (failure) {
      setError(failure instanceof ApiError && !failure.retryable ? failure.message : NO_ANSWER);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button variant="secondary" size="md" onClick={() => setMode("note")}>
        Leave a note
      </Button>
      <Button variant="primary" size="md" onClick={() => setMode("task")}>
        New task
      </Button>
      {mode ? (
        <div
          className="veu"
          style={{ position: "fixed" }}
          onClick={(e) => e.target === e.currentTarget && setMode(null)}
        >
          <section
            ref={dialog}
            className="dlg"
            role="dialog"
            aria-modal="true"
            aria-label={mode === "note" ? "Note for the team" : "New task"}
            style={{ color: "var(--ink)" }}
          >
            <h2 className="tt">{mode === "note" ? "Note for the team" : "New task"}</h2>
            <label className="campo">
              {mode === "note" ? "What the next shift should know" : "What needs doing"}
              <input
                className="inp"
                type="text"
                maxLength={120}
                placeholder={mode === "note" ? "e.g. Sandwiches are sold out today." : "e.g. Descale the machine"}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            {mode === "task" ? (
              <div className="g2">
                <label className="campo">
                  Who
                  <select className="inp" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
                    {people.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.who}
                      </option>
                    ))}
                    <option value="">Anyone on shift</option>
                  </select>
                </label>
                <label className="campo">
                  Repeat
                  <select className="inp" value={repeat} onChange={(e) => setRepeat(e.target.value)}>
                    {REPEATS.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            ) : (
              <p className="p mu">It shows on the counter’s Tasks tab for two days.</p>
            )}
            {error ? (
              <p className="aviso sm" role="alert">
                {error}
              </p>
            ) : null}
            <div className="ch">
              <Button
                variant="primary"
                size="md"
                onClick={() => void create()}
                disabled={busy || title.trim().length < 2}
              >
                {mode === "note" ? "Leave note" : "Add task"}
              </Button>
              <Button variant="ghost" size="md" onClick={() => setMode(null)}>
                Cancel
              </Button>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
