"use client";

import type { Route } from "next";
import Link from "next/link";
import { useRef, useState } from "react";
import { Icon } from "@/components/brand/icons";
import { Wordmark } from "@/components/brand/mark";
import { PageHeader } from "@/components/customer/page-header";
import { PendingOperation } from "@/components/pending-operation";
import { Button } from "@/components/ui/bramble";
import { ApiError, NO_ANSWER } from "@/lib/api-client";
import type { StockItem } from "@/server/operations/stock";
import { NavBalcao } from "./nav-balcao";

const messageOf = (error: unknown) =>
  error instanceof ApiError ? (error.retryable ? NO_ANSWER : error.message) : NO_ANSWER;

/** "Expected 6 punnets, 1 short" (BalcaoEstoque) or "Ordered 7 punnets, 1 over" (BalcaoEntrega). */
function against(prefix: string, expected: number, unit: string, value: number) {
  const diff = value - expected;
  return `${prefix} ${expected} ${unit}${diff ? `, ${Math.abs(diff)} ${diff > 0 ? "over" : "short"}` : ""}`;
}

function Stepper({
  item,
  value,
  line,
  onChange,
}: {
  item: StockItem;
  value: number;
  line: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="li">
      <div style={{ flex: "1", minWidth: "0" }}>
        <h2 className="st">{item.name}</h2>
        <p className="sm mu">{line}</p>
      </div>
      <button
        className="ib"
        type="button"
        aria-label={`Less ${item.name}`}
        onClick={() => onChange(Math.max(0, value - 1))}
      >
        <Icon name="minus" size={20} />
      </button>
      <span className="st num" style={{ width: "28px", textAlign: "center" }} aria-live="polite">
        {value}
      </span>
      <button
        className="ib"
        type="button"
        aria-label={`More ${item.name}`}
        onClick={() => onChange(Math.min(9999, value + 1))}
      >
        <Icon name="plus" size={20} />
      </button>
    </div>
  );
}

function useCounts(items: StockItem[], start: (item: StockItem) => number) {
  const [values, setValues] = useState(() => Object.fromEntries(items.map((item) => [item.id, start(item)])));
  return [values, setValues] as const;
}

/** design-handoff/source/BalcaoEstoque. The count starts at what the books expect. */
export function CounterStock({ items: initial }: { items: StockItem[] }) {
  const [items, setItems] = useState(initial);
  const [values, setValues] = useCounts(initial, (item) => Math.max(0, item.level));
  const [reason, setReason] = useState<"waste" | "unrecorded" | "delivery">("waste");
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);
  const operation = useRef(new PendingOperation());

  const change = (id: string, value: number) => {
    setValues((current) => ({ ...current, [id]: value }));
    setState("idle");
  };

  const save = async () => {
    setState("saving");
    setError(null);
    try {
      const result = await operation.current.send<{ items: StockItem[] }>("/api/staff/stock/count", {
        counts: items.map((item) => ({ itemId: item.id, counted: values[item.id] ?? 0 })),
        reason,
      });
      setItems(result.items);
      setState("saved");
    } catch (failure) {
      setError(messageOf(failure));
      setState("idle");
    }
  };

  return (
    <div className="tela">
      <div className="rola">
        <PageHeader
          field="var(--peach)"
          label={<Wordmark style={{ paddingTop: "2px" }} />}
          mascot={{ name: "walk", width: 118, height: 104, color: "var(--berry-print)" }}
          height={104}
          title="Stock count"
          line="Count what’s on the shelf right now."
        />
        <div>
          {items.map((item) => {
            const value = values[item.id] ?? 0;
            return (
              <Stepper
                key={item.id}
                item={item}
                value={value}
                line={against("Expected", Math.max(0, item.level), item.unit, value)}
                onChange={(next) => change(item.id, next)}
              />
            );
          })}
        </div>
        <label className="campo">
          Why the difference
          <select className="inp" value={reason} onChange={(e) => setReason(e.target.value as typeof reason)}>
            <option value="waste">Waste or spoiled</option>
            <option value="unrecorded">Used but not recorded</option>
            <option value="delivery">Delivery not logged yet</option>
          </select>
        </label>
        {error ? (
          <p className="aviso sm" role="alert">
            {error}
          </p>
        ) : null}
        <div style={{ paddingBottom: "4px" }}>
          <div className="cheio">
            <Button variant="primary" size="md" onClick={() => void save()} disabled={state === "saving"}>
              {state === "saved" ? "Count saved" : state === "saving" ? "Saving…" : "Save count"}
            </Button>
          </div>
        </div>
        <Link
          href={"/staff/counter/stock/delivery" as Route}
          className="brm-btn brm-btn-secondary brm-btn-md lk"
          style={{ width: "100%" }}
        >
          Log a delivery
        </Link>
      </div>
      <NavBalcao active="stock" />
    </div>
  );
}

/** design-handoff/source/BalcaoEntrega. Items on order first, starting at the ordered amount. */
export function CounterDelivery({ items: initial }: { items: StockItem[] }) {
  const [items] = useState(() => [...initial].sort((a, b) => Number(b.onOrder > 0) - Number(a.onOrder > 0)));
  const [values, setValues] = useCounts(initial, (item) => item.onOrder);
  const [note, setNote] = useState<"supplier" | "next" | "extra">("supplier");
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string | null>(null);
  const operation = useRef(new PendingOperation());

  const differs = items.some((item) => item.onOrder > 0 && (values[item.id] ?? 0) !== item.onOrder);
  const nothing = items.every((item) => (values[item.id] ?? 0) === 0);

  const save = async () => {
    setState("saving");
    setError(null);
    try {
      await operation.current.send("/api/staff/stock/delivery", {
        items: items
          .filter((item) => item.onOrder > 0 || (values[item.id] ?? 0) > 0)
          .map((item) => ({ itemId: item.id, quantity: values[item.id] ?? 0 })),
        note: differs ? note : null,
      });
      setState("saved");
    } catch (failure) {
      setError(messageOf(failure));
      setState("idle");
    }
  };

  return (
    <div className="tela">
      <div className="rola">
        <PageHeader
          field="var(--terracotta)"
          back={{ href: "/staff/counter/stock" as Route, label: "Back to Stock", text: "Stock" }}
          mascot={{ name: "corre", width: 126, height: 104, color: "var(--surface)", motion: "corre" }}
          height={104}
          title="Log a delivery"
          line="Check the boxes against the order."
        />
        <div>
          {items.map((item) => {
            const value = values[item.id] ?? 0;
            return (
              <Stepper
                key={item.id}
                item={item}
                value={value}
                line={item.onOrder > 0 ? against("Ordered", item.onOrder, item.unit, value) : "Not on this order"}
                onChange={(next) => {
                  setValues((current) => ({ ...current, [item.id]: next }));
                  setState("idle");
                }}
              />
            );
          })}
        </div>
        <label className="campo">
          If something is missing
          <select className="inp" value={note} onChange={(e) => setNote(e.target.value as typeof note)}>
            <option value="supplier">Tell the supplier</option>
            <option value="next">Coming in the next delivery</option>
            <option value="extra">We ordered too many</option>
          </select>
        </label>
        {error ? (
          <p className="aviso sm" role="alert">
            {error}
          </p>
        ) : null}
        <div style={{ paddingBottom: "4px" }}>
          <div className="cheio">
            <Button
              variant="primary"
              size="md"
              onClick={() => void save()}
              disabled={state !== "idle" || (nothing && !differs)}
            >
              {state === "saved" ? "Added to stock" : state === "saving" ? "Adding…" : "Add to stock"}
            </Button>
          </div>
        </div>
      </div>
      <NavBalcao active="stock" />
    </div>
  );
}
