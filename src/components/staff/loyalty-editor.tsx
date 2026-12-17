"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/brand/icons";
import { Mark } from "@/components/brand/mark";
import { STAMP_TILT, StampSticker } from "@/components/brand/stamps";
import { Button, Chip } from "@/components/ui/bramble";
import { ApiError, NO_ANSWER, api } from "@/lib/api-client";
import { PALETTES } from "@/lib/program-look";
import type { ProgramColor, ProgramRule } from "@/lib/types";

const CHIP: Record<string, string> = { coffee: "Coffee", bowl: "Açaí bowls", sandwich: "Sandwiches" };
const EARNS: Record<string, string> = {
  coffee: "Any coffee, one stamp each: espresso, filter, milk coffees and specials.",
  bowl: "Any açaí or granola bowl, one stamp each.",
  sandwich: "Any sandwich, one stamp each.",
};
const COLOURS: { key: ProgramColor; label: string }[] = [
  { key: "berry", label: "Berry" },
  { key: "peach", label: "Peach" },
  { key: "blush", label: "Blush" },
];

type Draft = { name: string; reward: string; stampsRequired: number; color: ProgramColor; avg: string; price: string };

const toDraft = (rule: ProgramRule): Draft => ({
  name: rule.name,
  reward: rule.reward,
  stampsRequired: rule.stampsRequired,
  color: rule.color,
  avg: rule.avgPriceCents === null ? "" : (rule.avgPriceCents / 100).toFixed(2),
  price: rule.rewardPriceCents === null ? "" : (rule.rewardPriceCents / 100).toFixed(2),
});
const euros = (text: string) => {
  const value = Number.parseFloat(text.replace(",", "."));
  return Number.isFinite(value) && value > 0 ? value : null;
};
const eur = (value: number) => `€${value.toFixed(2)}`;

/** design-handoff/source/PainelFidelidade with PtPublish. Only owners publish; managers can read. */
export function LoyaltyEditor({ rules: initial, canPublish }: { rules: ProgramRule[]; canPublish: boolean }) {
  const [rules, setRules] = useState(initial);
  const [id, setId] = useState(initial[0]?.id ?? "coffee");
  const [drafts, setDrafts] = useState(() => Object.fromEntries(initial.map((rule) => [rule.id, toDraft(rule)])));
  const [confirming, setConfirming] = useState(false);
  const [published, setPublished] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialog = useRef<HTMLElement>(null);

  const rule = rules.find((r) => r.id === id) ?? rules[0];
  const draft = drafts[id];

  useEffect(() => {
    if (!confirming) return;
    dialog.current?.querySelector<HTMLElement>("button")?.focus();
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setConfirming(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirming]);

  if (!rule || !draft) return null;
  const update = (patch: Partial<Draft>) => {
    setDrafts((all) => ({ ...all, [id]: { ...draft, ...patch } }));
    setPublished(false);
    setError(null);
  };

  const avg = euros(draft.avg);
  const price = euros(draft.price);
  const priced = avg !== null && price !== null;
  // The smallest number of stamps that keeps the return at 10% or less.
  const suggested = priced ? Math.ceil(+(price / (avg * 0.1)).toFixed(6)) : 0;
  const share = priced ? `${((price / (avg * draft.stampsRequired)) * 100).toFixed(1)}%` : "–";
  const explain = priced
    ? `${draft.stampsRequired} at ${eur(avg)} is ${eur(avg * draft.stampsRequired)} spent for a ${eur(price)} reward. To stay at 10% or less, ask for ${suggested} stamps.`
    : "Enter both prices to see how much goes back.";
  const offerSuggestion = priced && suggested !== draft.stampsRequired && suggested >= 2 && suggested <= 15;

  const example = Math.max(0, Math.min(draft.stampsRequired - 3, draft.stampsRequired - 1));
  const palette = PALETTES[draft.color];

  const publish = async () => {
    setBusy(true);
    setError(null);
    try {
      const saved = await api<ProgramRule>(`/api/staff/programs/${id}`, {
        method: "PUT",
        body: {
          name: draft.name,
          reward: draft.reward,
          stampsRequired: draft.stampsRequired,
          color: draft.color,
          avgPriceCents: avg === null ? null : Math.round(avg * 100),
          rewardPriceCents: price === null ? null : Math.round(price * 100),
        },
      });
      setRules((all) => all.map((r) => (r.id === saved.id ? saved : r)));
      setDrafts((all) => ({ ...all, [saved.id]: toDraft(saved) }));
      setPublished(true);
      setConfirming(false);
    } catch (failure) {
      setError(failure instanceof ApiError && !failure.retryable ? failure.message : NO_ANSWER);
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="ch" role="group" aria-label="Card">
        {rules.map((r) => (
          <Chip
            key={r.id}
            tone="neutral"
            selected={r.id === id}
            onToggle={() => {
              setId(r.id);
              setPublished(false);
              setError(null);
            }}
          >
            {CHIP[r.id] ?? r.name}
          </Chip>
        ))}
      </div>
      <div className="duo">
        <div style={{ flex: "3 1 440px", display: "flex", flexDirection: "column", gap: "24px", minWidth: "0" }}>
          <div className="g2">
            <label className="campo">
              Name on the card
              <input
                className="inp"
                type="text"
                maxLength={40}
                value={draft.name}
                onChange={(e) => update({ name: e.target.value })}
              />
            </label>
            <label className="campo">
              Reward
              <input
                className="inp"
                type="text"
                maxLength={60}
                value={draft.reward}
                onChange={(e) => update({ reward: e.target.value })}
              />
            </label>
            <label className="campo">
              Average price of one, in €
              <input
                className="inp"
                type="text"
                inputMode="decimal"
                value={draft.avg}
                onChange={(e) => update({ avg: e.target.value })}
              />
            </label>
            <label className="campo">
              Menu price of the reward, in €
              <input
                className="inp"
                type="text"
                inputMode="decimal"
                value={draft.price}
                onChange={(e) => update({ price: e.target.value })}
              />
            </label>
            <div className="campo">
              <span>Stamps to fill it</span>
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <button
                  className="ib"
                  type="button"
                  aria-label="Fewer"
                  onClick={() => update({ stampsRequired: Math.max(2, draft.stampsRequired - 1) })}
                >
                  <Icon name="minus" size={20} />
                </button>
                <span className="tt num" style={{ minWidth: "36px", textAlign: "center" }} aria-live="polite">
                  {draft.stampsRequired}
                </span>
                <button
                  className="ib"
                  type="button"
                  aria-label="More"
                  onClick={() => update({ stampsRequired: Math.min(30, draft.stampsRequired + 1) })}
                >
                  <Icon name="plus" size={20} />
                </button>
              </div>
            </div>
            <div className="campo">
              <span>Card colour</span>
              <div className="ch">
                {COLOURS.map((colour) => (
                  <Chip
                    key={colour.key}
                    tone="neutral"
                    selected={draft.color === colour.key}
                    onToggle={() => update({ color: colour.key })}
                  >
                    {colour.label}
                  </Chip>
                ))}
              </div>
            </div>
          </div>
          <div className="card" style={{ padding: "20px" }}>
            <h2 className="st">What earns a stamp</h2>
            <p className="p mu">{EARNS[id] ?? `Any ${rule.itemName}, one stamp each.`}</p>
          </div>
          <div
            className="card"
            style={{ padding: "20px", display: "flex", flexWrap: "wrap", gap: "20px", alignItems: "center" }}
          >
            <p className="dm num" style={{ flex: "none" }} aria-live="polite">
              {share}
            </p>
            <div style={{ flex: "1 1 260px" }}>
              <h2 className="st">Back to the customer</h2>
              <p className="p">{explain}</p>
            </div>
            {offerSuggestion ? (
              <Button variant="secondary" size="md" onClick={() => update({ stampsRequired: suggested })}>
                Use {suggested} stamps
              </Button>
            ) : null}
          </div>
          {error ? (
            <p className="aviso sm" role="alert">
              {error}
            </p>
          ) : null}
          <div className="ch">
            <Button variant="primary" size="md" onClick={() => setConfirming(true)} disabled={!canPublish || busy}>
              {published ? "Published" : "Publish rule"}
            </Button>
            <Button
              variant="ghost"
              size="md"
              onClick={() => {
                setDrafts((all) => ({ ...all, [id]: toDraft(rule) }));
                setPublished(false);
              }}
            >
              Discard changes
            </Button>
          </div>
          {!canPublish ? <p className="sm mu">Only the owner can publish a rule. You can try numbers here.</p> : null}
          {rule.started > 0 ? (
            <p className="sm mu">
              {rule.started} {rule.started === 1 ? "customer has" : "customers have"} this card started. A new rule
              applies from their next card.
            </p>
          ) : null}
        </div>
        <div style={{ flex: "2 1 340px", display: "flex", flexDirection: "column", gap: "14px", minWidth: "0" }}>
          <h2 className="tt">What customers see</h2>
          <div
            style={{
              position: "relative",
              overflow: "hidden",
              background: palette.field,
              color: palette.text,
              borderRadius: "28px",
              padding: "26px 24px",
              display: "flex",
              flexDirection: "column",
              gap: "16px",
              maxWidth: "420px",
            }}
          >
            <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
              <span className="dl num" style={{ fontSize: "168px", lineHeight: "140px" }}>
                {draft.stampsRequired - example}
              </span>
              <span style={{ lineHeight: "0", color: palette.mascotColor }}>
                <Mark name="danca" width={165} height={168} color="currentColor" />
              </span>
            </div>
            <h3 className="dm" style={{ fontSize: "32px", lineHeight: "34px" }}>
              more to {draft.reward.replace(/,\s*free$/i, "")}, free
            </h3>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
                gap: "10px",
                justifyItems: "center",
              }}
            >
              {Array.from({ length: draft.stampsRequired }, (_, i) =>
                i < example ? (
                  <span key={i} style={{ display: "grid" }}>
                    <StampSticker size={44} tilt={STAMP_TILT[i % 5]} />
                  </span>
                ) : (
                  <span
                    key={i}
                    className="num"
                    style={{
                      width: "44px",
                      height: "44px",
                      boxSizing: "border-box",
                      border: `2px dashed ${palette.text}`,
                      color: palette.text,
                      borderRadius: "999px",
                      display: "grid",
                      placeItems: "center",
                      fontSize: "14px",
                      fontWeight: 700,
                    }}
                  >
                    {i + 1}
                  </span>
                ),
              )}
            </div>
            <p className="sm">
              {draft.name}, {example} of {draft.stampsRequired}
            </p>
          </div>
          <p className="sm mu">
            Extra stamps start the next card. Customers redeem one reward at a time. Stamps don’t expire.
          </p>
        </div>
      </div>
      {confirming ? (
        <div
          className="veu"
          style={{ position: "fixed" }}
          onClick={(e) => e.target === e.currentTarget && setConfirming(false)}
        >
          <section ref={dialog} className="dlg" role="dialog" aria-modal="true" aria-label="Publish this rule?">
            <h2 className="tt">Publish this rule?</h2>
            <p className="p">
              <b>{draft.name}</b>: {draft.stampsRequired} stamps for {draft.reward}.
            </p>
            <p className="p mu">
              Cards already started finish with the old rule. The new one applies from each customer’s next card.
            </p>
            <div className="ch">
              <Button variant="primary" size="md" onClick={() => void publish()} disabled={busy}>
                Publish
              </Button>
              <Button variant="ghost" size="md" onClick={() => setConfirming(false)}>
                Keep editing
              </Button>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
