"use client";

import { useState } from "react";
import { Badge, Button, Chip } from "@/components/ui/bramble";
import { ApiError, NO_ANSWER, api } from "@/lib/api-client";
import type { StockInsight } from "@/server/operations/stock";

const lastsUntil = (item: StockInsight, weekdays: string[]) => {
  if (item.daysLeft === null) return "Not enough counts yet";
  if (item.daysLeft <= 0) return "Today";
  if (item.daysLeft === 1) return "Tomorrow";
  if (item.daysLeft < 7) return weekdays[item.daysLeft] ?? "This week";
  return item.daysLeft < 14 ? "Next week" : "Over 2 weeks";
};

/** design-handoff/source/PainelEstoque: levels against minimums, and the suggested order. */
export function StockPanel({
  initial,
  weekdays,
  children,
}: {
  initial: StockInsight[];
  /** Weekday names from today on, worked out on the server. */
  weekdays: string[];
  /** "Latest changes", rendered on the server. */
  children?: React.ReactNode;
}) {
  const [items, setItems] = useState(initial);
  const [low, setLow] = useState(false);
  const [ordered, setOrdered] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rows = items.filter((item) => !low || Math.max(0, item.level) < item.minimum);
  const suggestion = items.filter((item) => item.suggested > 0);

  const order = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ items: StockInsight[] }>("/api/staff/stock/orders", {
        body: { items: suggestion.map((item) => ({ itemId: item.id, quantity: item.suggested })) },
      });
      setItems(result.items);
      setOrdered(true);
    } catch (failure) {
      setError(failure instanceof ApiError && !failure.retryable ? failure.message : NO_ANSWER);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div style={{ flex: "3 1 520px", minWidth: "0", display: "flex", flexDirection: "column", gap: "16px" }}>
        <div className="ch" role="group" aria-label="Filter">
          <Chip tone="neutral" selected={!low} onToggle={() => setLow(false)}>
            All
          </Chip>
          <Chip tone="neutral" selected={low} onToggle={() => setLow(true)}>
            Running low
          </Chip>
        </div>
        <div className="tw">
          <table className="tb" style={{ minWidth: "640px" }}>
            <thead>
              <tr>
                <th scope="col" style={{ width: "30%" }}>
                  Item
                </th>
                <th scope="col" style={{ width: "38%" }}>
                  On hand
                </th>
                <th scope="col" style={{ width: "16%" }}>
                  Lasts until
                </th>
                <th scope="col" style={{ width: "16%" }}>
                  Status
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((item) => {
                const level = Math.max(0, item.level);
                const pct = Math.min(100, item.minimum ? (level / (item.minimum * 2)) * 100 : 100);
                const isLow = level < item.minimum;
                return (
                  <tr key={item.id}>
                    <th scope="row">
                      <span style={{ display: "block" }}>{item.name}</span>
                      <span className="sm mu" style={{ display: "block", fontWeight: "400" }}>
                        {item.category}
                      </span>
                    </th>
                    <td>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: "12px" }} className="num">
                        <span>
                          {level} {item.unit}
                        </span>
                        <span className="sm mu">Minimum {item.minimum}</span>
                      </div>
                      <div className="med" style={{ marginTop: "6px" }} aria-hidden="true">
                        <div style={{ width: `${pct}%`, height: "100%", background: "var(--ink)" }} />
                        <div
                          style={{
                            position: "absolute",
                            left: "50%",
                            top: "0",
                            width: "3px",
                            height: "100%",
                            background: "var(--terracotta)",
                          }}
                        />
                      </div>
                    </td>
                    <td>{lastsUntil(item, weekdays)}</td>
                    <td>
                      {isLow ? (
                        <Badge tone="peach">{item.onOrder ? "On order" : "Low"}</Badge>
                      ) : (
                        <span className="sm mu">Good</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="sm mu">The orange mark is each item’s minimum.</p>
      </div>
      <div style={{ flex: "1 1 320px", minWidth: "0", display: "flex", flexDirection: "column", gap: "24px" }}>
        <section
          className="card"
          style={{
            padding: "20px",
            background: "var(--peach)",
            borderColor: "var(--peach)",
            color: "var(--on-accent)",
            display: "flex",
            flexDirection: "column",
            gap: "12px",
          }}
        >
          <h2 className="tt">Suggested order</h2>
          {suggestion.length ? (
            <>
              <div>
                {suggestion.map((item) => (
                  <p
                    key={item.id}
                    className="p"
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      padding: "8px 0",
                      borderBottom: "2px solid #dba77f",
                    }}
                  >
                    <span>{item.name}</span>
                    <span className="num">
                      {item.suggested} {item.unit}
                    </span>
                  </p>
                ))}
              </div>
              <p className="sm">Brings each one to twice its minimum. Check with your supplier first.</p>
              {error ? (
                <p className="sm" role="alert" style={{ fontWeight: 700 }}>
                  {error}
                </p>
              ) : null}
              <div className="cheio">
                <Button variant="primary" size="md" onClick={() => void order()} disabled={busy}>
                  Mark as ordered
                </Button>
              </div>
            </>
          ) : (
            <p className="p">
              {ordered
                ? "Marked as ordered. The counter checks the delivery against it."
                : "Nothing to order. Everything is above its minimum or already on order."}
            </p>
          )}
        </section>
        {children}
      </div>
    </>
  );
}
