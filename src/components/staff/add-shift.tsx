"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/bramble";
import { ApiError, NO_ANSWER, api } from "@/lib/api-client";

/** "Add a shift" under Today’s shifts. */
export function AddShift({
  people,
  today,
  opensAt,
  closesAt,
}: {
  people: { id: string; who: string }[];
  today: string;
  opensAt: string;
  closesAt: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [who, setWho] = useState(people[0]?.id ?? "");
  const [day, setDay] = useState(today);
  const [starts, setStarts] = useState(opensAt);
  const [ends, setEnds] = useState(closesAt);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    box.current?.querySelector<HTMLElement>("select")?.focus();
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const save = async () => {
    if (ends <= starts) return setError("The shift must end after it starts.");
    setBusy(true);
    try {
      await api("/api/staff/shifts", { body: { staffId: who, day, starts, ends } });
      setOpen(false);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof ApiError && !caught.retryable ? caught.message : NO_ANSWER);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div>
        <Button variant="secondary" size="md" onClick={() => setOpen(true)} disabled={!people.length}>
          Add a shift
        </Button>
      </div>
      {open ? (
        <div
          className="veu"
          style={{ position: "fixed" }}
          onClick={(e) => e.target === e.currentTarget && setOpen(false)}
        >
          <section
            ref={box}
            className="dlg"
            role="dialog"
            aria-modal="true"
            aria-label="Add a shift"
            style={{ color: "var(--ink)" }}
          >
            <h2 className="tt">Add a shift</h2>
            <div className="g2">
              <label className="campo">
                Who
                <select className="inp" value={who} onChange={(e) => setWho(e.target.value)}>
                  {people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.who}
                    </option>
                  ))}
                </select>
              </label>
              <label className="campo">
                Day
                <input className="inp" type="date" min={today} value={day} onChange={(e) => setDay(e.target.value)} />
              </label>
              <label className="campo">
                From
                <input
                  className="inp"
                  type="time"
                  value={starts}
                  onChange={(e) => (setStarts(e.target.value), setError(null))}
                />
              </label>
              <label className="campo">
                To
                <input
                  className="inp"
                  type="time"
                  value={ends}
                  onChange={(e) => (setEnds(e.target.value), setError(null))}
                />
              </label>
            </div>
            {error ? (
              <p className="err" role="alert">
                {error}
              </p>
            ) : null}
            <div className="ch">
              <Button variant="primary" size="md" onClick={() => void save()} disabled={busy}>
                Add shift
              </Button>
              <Button variant="ghost" size="md" onClick={() => setOpen(false)}>
                Cancel
              </Button>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
