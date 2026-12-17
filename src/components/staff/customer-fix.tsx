"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/brand/icons";
import { PendingOperation } from "@/components/pending-operation";
import { Button, Chip } from "@/components/ui/bramble";
import { ApiError, NO_ANSWER } from "@/lib/api-client";
import type { ProgramBalance } from "@/lib/types";

/** PtFix: the "Fix a balance" dialog on PainelCliente. Owners and managers only (the route checks too). */
export function CustomerFix({ code, programs }: { code: string; programs: ProgramBalance[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [programId, setProgramId] = useState(programs[0]?.id ?? "coffee");
  const [delta, setDelta] = useState(1);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const operation = useRef(new PendingOperation());
  const dialog = useRef<HTMLElement>(null);
  const program = programs.find((p) => p.id === programId) ?? programs[0];
  const balance = Math.max(0, program?.balance ?? 0);

  useEffect(() => {
    if (!open) return;
    dialog.current?.querySelector<HTMLElement>("button, input")?.focus();
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await operation.current.send("/api/staff/adjust", { code, program: programId, delta, note: note.trim() });
      setOpen(false);
      setNote("");
      setDelta(1);
      router.refresh();
    } catch (failure) {
      setError(failure instanceof ApiError && !failure.retryable ? failure.message : NO_ANSWER);
    } finally {
      setBusy(false);
    }
  };

  const signed = delta > 0 ? `+${delta}` : delta < 0 ? `−${Math.abs(delta)}` : "0";

  return (
    <>
      <Button variant="secondary" size="md" onClick={() => setOpen(true)}>
        Fix a balance
      </Button>
      {open && program ? (
        <div
          className="veu"
          style={{ position: "fixed" }}
          onClick={(e) => e.target === e.currentTarget && setOpen(false)}
        >
          <section ref={dialog} className="dlg" role="dialog" aria-modal="true" aria-label="Fix a balance">
            <h2 className="tt">Fix a balance</h2>
            {programs.length > 1 ? (
              <div className="ch" role="group" aria-label="Card">
                {programs.map((p) => (
                  <Chip key={p.id} tone="neutral" selected={p.id === programId} onToggle={() => setProgramId(p.id)}>
                    {p.name}
                  </Chip>
                ))}
              </div>
            ) : null}
            <p className="p">
              {program.name} card, {program.progress} of {program.stampsRequired} today
              {program.ready ? `, ${program.ready} free ready` : ""}.
            </p>
            <div className="ch">
              <button
                className="ib"
                type="button"
                aria-label="One less"
                onClick={() => setDelta((d) => Math.max(-20, d - 1 === 0 ? -1 : d - 1))}
              >
                <Icon name="minus" size={20} />
              </button>
              <span className="tt num" style={{ minWidth: "48px", textAlign: "center" }} aria-live="polite">
                {signed}
              </span>
              <button
                className="ib"
                type="button"
                aria-label="One more"
                onClick={() => setDelta((d) => Math.min(20, d + 1 === 0 ? 1 : d + 1))}
              >
                <Icon name="plus" size={20} />
              </button>
              <span className="p mu num">New balance {balance + delta}</span>
            </div>
            <label className="campo">
              Reason
              <input
                className="inp"
                type="text"
                maxLength={200}
                placeholder="e.g. Scanner failed, receipt checked"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            {error ? (
              <p className="aviso sm" role="alert">
                {error}
              </p>
            ) : null}
            <div className="ch">
              <Button
                variant="primary"
                size="md"
                onClick={() => void save()}
                disabled={busy || note.trim().length < 3 || balance + delta < 0}
              >
                Save the fix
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
