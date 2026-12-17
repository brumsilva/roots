"use client";

import { useState } from "react";
import { Icon } from "@/components/brand/icons";
import { PageHeader } from "@/components/customer/page-header";
import { Chip } from "@/components/ui/bramble";
import type { StaffMemberView } from "@/lib/types";
import { customerName } from "./counter-confirm";

const CHIP: Record<string, string> = { coffee: "Coffee", bowl: "Bowls", sandwich: "Sandwiches" };

/** design-handoff/source/BalcaoAjuste with BtNoAdj. The route checks the role too (API-S9, AG-03). */
export function CounterAdjust({
  member,
  isManager,
  busy,
  error,
  saved,
  onSave,
  onBack,
}: {
  member: StaffMemberView;
  isManager: boolean;
  busy: boolean;
  error: string | null;
  saved: boolean;
  onSave: (program: string, delta: number, note: string) => void;
  onBack: () => void;
}) {
  const [program, setProgram] = useState(member.programs[0]?.id ?? "coffee");
  const [delta, setDelta] = useState(1);
  const [note, setNote] = useState("");
  const balance = Math.max(0, member.programs.find((item) => item.id === program)?.balance ?? 0);
  const name = customerName(member);
  const short = note.trim().length < 3;
  const label = saved ? "Saved to the history" : short ? "Add a reason to save" : "Save the fix";

  return (
    <div className="rola">
      <PageHeader
        field="var(--peach)"
        backButton={{ label: `Back to ${name}`, text: name, onClick: onBack }}
        mascot={{ name: "walk", width: 104, height: 92, color: "var(--berry-print)" }}
        height={92}
        title="Fix the balance"
        line="Goes into the history with your name."
      />
      {isManager ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div className="campo">
            <span>Which card</span>
            <div className="ch" role="group" aria-label="Which card">
              {member.programs.map((item) => (
                <Chip
                  key={item.id}
                  tone="neutral"
                  selected={program === item.id}
                  onToggle={() => (setProgram(item.id), setDelta(1))}
                >
                  {CHIP[item.id] ?? item.name}
                </Chip>
              ))}
            </div>
          </div>
          <div
            className="card"
            style={{ display: "flex", alignItems: "center", gap: "16px", justifyContent: "space-between" }}
          >
            <button
              className="ib"
              type="button"
              aria-label="One stamp less"
              onClick={() => setDelta((d) => Math.max(-balance, -20, d - 1 === 0 ? -1 : d - 1))}
            >
              <Icon name="minus" size={20} />
            </button>
            <div style={{ textAlign: "center" }}>
              <p className="dm num" aria-live="polite">
                {delta > 0 ? `+${delta}` : `−${Math.abs(delta)}`}
              </p>
              <p className="sm mu num" style={{ marginTop: "6px" }}>
                From {balance} to {balance + delta}
              </p>
            </div>
            <button
              className="ib"
              type="button"
              aria-label="One stamp more"
              onClick={() => setDelta((d) => Math.min(20, d + 1 === 0 ? 1 : d + 1))}
            >
              <Icon name="plus" size={20} />
            </button>
          </div>
          {balance + delta < 0 ? (
            <p className="err" role="alert">
              A balance can’t go below zero.
            </p>
          ) : null}
          <label className="campo">
            Reason
            <textarea
              className="inp"
              rows={3}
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
          <div className="cheio">
            <button
              type="button"
              className="brm-btn brm-btn-primary brm-btn-md"
              onClick={() => onSave(program, delta, note.trim())}
              disabled={short || busy || balance + delta < 0 || saved}
              aria-busy={busy}
            >
              {label}
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <p className="aviso p">Only a manager can change a balance. Ask the manager on shift.</p>
          <button
            type="button"
            className="brm-btn brm-btn-secondary brm-btn-md"
            style={{ width: "100%" }}
            onClick={onBack}
          >
            Back to the card
          </button>
        </div>
      )}
    </div>
  );
}
