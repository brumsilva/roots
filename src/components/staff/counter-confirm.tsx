"use client";

import { Icon } from "@/components/brand/icons";
import { PageHeader } from "@/components/customer/page-header";
import { lookFor } from "@/lib/program-look";
import type { ProgramBalance, StaffMemberView } from "@/lib/types";

export const TILE: Record<string, { title: string; field: string }> = {
  coffee: { title: "Coffee", field: "var(--blush)" },
  bowl: { title: "Bowl", field: "#b99bc0" },
  sandwich: { title: "Sandwich", field: "var(--peach)" },
};

/** "Free coffee", "Free small açaí" (from "1 regular coffee, free", "1 small açaí, free"). */
export function freeName(reward: string): string {
  const item = reward
    .replace(/^\d+\s+/, "")
    .replace(/,\s*free$/i, "")
    .replace(/^regular\s+/i, "");
  return `Free ${item}`;
}

/** What the tile says under the item: "7 of 10", or "1 ready, then 2/10". */
const current = (program: ProgramBalance) =>
  program.ready > 0
    ? `${program.ready} ready, then ${program.progress}/${program.stampsRequired}`
    : `${program.progress} of ${program.stampsRequired}`;

export const customerName = (member: StaffMemberView) =>
  member.first_name ? `${member.first_name}${member.last_initial ? ` ${member.last_initial}` : ""}` : "Customer";

export const memberSince = (iso: string) =>
  `Member since ${new Intl.DateTimeFormat("en-IE", { month: "long", year: new Date(iso).getFullYear() === new Date().getFullYear() ? undefined : "numeric", timeZone: "Europe/Dublin" }).format(new Date(iso))}`;

/** design-handoff/source/BalcaoConfirmar (editing), with BtReward and BtFailed. */
export function CounterConfirm({
  member,
  counts,
  setCount,
  busy,
  failed,
  onConfirm,
  onRedeem,
  onAdjust,
  onBack,
}: {
  member: StaffMemberView;
  counts: Record<string, number>;
  setCount: (program: string, value: number) => void;
  busy: boolean;
  failed: string | null;
  onConfirm: () => void;
  onRedeem: (program: ProgramBalance) => void;
  onAdjust: () => void;
  onBack: () => void;
}) {
  const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
  const ready = member.programs.filter((program) => program.ready > 0);
  const label = failed ? "Try again" : total === 0 ? "Pick an item" : `Add ${total} stamp${total === 1 ? "" : "s"}`;

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <div className="rola" style={{ flex: "1 1 auto", gap: "18px", paddingBottom: "24px" }}>
        <PageHeader
          field="var(--terracotta)"
          backButton={{ label: "Back to Scan", text: "Scan", onClick: onBack }}
          mascot={{ name: "walk", width: 108, height: 96, color: "#fcf4e2" }}
          height={96}
          title={customerName(member)}
          line={memberSince(member.created_at)}
        />
        {ready.map((program) => (
          <div
            key={program.id}
            style={{
              background: "var(--peach)",
              color: "var(--on-accent)",
              borderRadius: "16px",
              padding: "14px 16px",
              display: "flex",
              alignItems: "center",
              gap: "12px",
            }}
          >
            <div style={{ flex: "1" }}>
              <p className="st">{freeName(program.reward)}</p>
              <p className="sm">From the {lookFor(program).word} card</p>
            </div>
            <button
              className="brm-btn brm-btn-secondary brm-btn-sm"
              type="button"
              style={{ minHeight: "44px" }}
              onClick={() => onRedeem(program)}
              disabled={busy}
            >
              Redeem
            </button>
          </div>
        ))}
        <section>
          <h2 className="tt">What did they get?</h2>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: `repeat(${member.programs.length}, minmax(0, 1fr))`,
              gap: "12px",
              marginTop: "14px",
            }}
          >
            {member.programs.map((program) => {
              const tile = TILE[program.id] ?? { title: program.itemName, field: "var(--blush)" };
              const count = counts[program.id] ?? 0;
              return (
                <div key={program.id} style={{ display: "flex", flexDirection: "column", gap: "12px", minWidth: "0" }}>
                  <button
                    className="peca"
                    type="button"
                    aria-label={`Add one ${tile.title}`}
                    onClick={() => total < 20 && setCount(program.id, count + 1)}
                    style={{ background: tile.field }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- fixed-colour product art */}
                    <img src={`/brand/${lookFor(program).product}.svg`} width={60} height={60} alt="" />
                    <span className="st">{tile.title}</span>
                    <span
                      className="sm num"
                      style={{ textAlign: "center", minHeight: "40px", display: "grid", placeItems: "center" }}
                    >
                      {current(program)}
                    </span>
                  </button>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <button
                      className="ib"
                      type="button"
                      aria-label={`Remove one ${tile.title}`}
                      onClick={() => setCount(program.id, Math.max(0, count - 1))}
                      disabled={count === 0}
                    >
                      <Icon name="minus" size={20} />
                    </button>
                    <span
                      className="dm num"
                      style={{ width: "52px", textAlign: "center", fontSize: "40px" }}
                      aria-live="polite"
                    >
                      {count}
                    </span>
                    <button
                      className="ib"
                      type="button"
                      aria-label={`Add one ${tile.title}`}
                      onClick={() => total < 20 && setCount(program.id, count + 1)}
                      disabled={total >= 20}
                    >
                      <Icon name="plus" size={20} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
        <div style={{ marginLeft: "-16px" }}>
          <button
            type="button"
            className="brm-btn brm-btn-ghost brm-btn-sm"
            style={{ minHeight: "44px" }}
            onClick={onAdjust}
          >
            Fix the balance
          </button>
        </div>
      </div>
      <div
        style={{
          flex: "none",
          padding: "16px 20px 32px",
          borderTop: "2px solid var(--line)",
          display: "flex",
          flexDirection: "column",
          gap: "12px",
        }}
      >
        {failed ? (
          <p className="aviso sm" role="alert">
            {failed}
          </p>
        ) : (
          <p className="sm mu">Confirm only after payment.</p>
        )}
        <div className="cheio">
          <button
            type="button"
            className="brm-btn brm-btn-primary brm-btn-md"
            onClick={onConfirm}
            disabled={total === 0 || busy}
            aria-busy={busy}
          >
            {label}
          </button>
        </div>
      </div>
    </div>
  );
}
