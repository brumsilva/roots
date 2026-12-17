"use client";

import { useState } from "react";
import { Button } from "@/components/ui/bramble";
import { ApiError, NO_ANSWER, api } from "@/lib/api-client";
import { hoursText, limitText, offerStatus, overlapToday, weekBars, whenText } from "@/lib/offers";
import type { Promotion } from "@/lib/types";

const BAR = ["var(--peach)", "var(--terracotta)", "var(--blush)", "var(--berry-soft)"];
const dayHead = (day: string) =>
  new Intl.DateTimeFormat("en-IE", { weekday: "short", day: "numeric", timeZone: "UTC" })
    .format(new Date(`${day}T12:00:00Z`))
    .replace(",", "");

/** design-handoff/source/PainelPromocoes: the week on one line, clashes, and every offer with its switch. */
export function OffersScreen({
  initial,
  week,
  today,
  nowIso,
}: {
  initial: Promotion[];
  week: string[];
  /** The café's day, "YYYY-MM-DD". */
  today: string;
  nowIso: string;
}) {
  const now = new Date(nowIso);
  const [offers, setOffers] = useState(initial);
  const [allowed, setAllowed] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const todayIndex = week.indexOf(today);

  const toggle = async (offer: Promotion, active: boolean) => {
    setError(null);
    setOffers((all) => all.map((o) => (o.id === offer.id ? { ...o, active } : o)));
    try {
      const saved = await api<Promotion>(`/api/staff/promotions/${offer.id}`, { method: "PATCH", body: { active } });
      setOffers((all) => all.map((o) => (o.id === saved.id ? saved : o)));
    } catch (failure) {
      setOffers((all) => all.map((o) => (o.id === offer.id ? offer : o)));
      setError(failure instanceof ApiError && !failure.retryable ? failure.message : NO_ANSWER);
    }
  };

  const visible = offers.filter((offer) => offerStatus(offer, now) !== "Ended" && offer.active);
  const rows = visible.map((offer) => ({ offer, bars: weekBars(offer, week) })).filter((row) => row.bars.length > 0);
  const clash = overlapToday(offers, now);
  const clashKey = clash ? `${clash.a.id}:${clash.b.id}` : null;
  const toPause = clash ? (clash.a.kind === "stamps" ? clash.a : clash.b.kind === "stamps" ? clash.b : clash.a) : null;

  return (
    <>
      <div className="card" style={{ padding: "0", overflowX: "auto" }}>
        <div
          style={{
            minWidth: "820px",
            padding: "20px",
            display: "grid",
            gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
            gap: "10px 8px",
          }}
        >
          {week.map((day, i) => (
            <p
              key={day}
              className="st"
              style={{
                gridColumn: String(i + 1),
                gridRow: "1",
                padding: "6px 12px",
                borderRadius: "999px",
                ...(i === todayIndex && { background: "var(--ink)", color: "var(--surface)" }),
              }}
            >
              {dayHead(day)}
            </p>
          ))}
          {rows.map(({ offer, bars }, row) =>
            bars.map(([from, to]) => (
              <div
                key={`${offer.id}-${from}`}
                style={{
                  gridColumn: `${from + 1} / ${to + 2}`,
                  gridRow: String(row + 2),
                  background: BAR[row % BAR.length],
                  color: "var(--on-accent)",
                  borderRadius: "12px",
                  padding: "10px 12px",
                  minWidth: "0",
                }}
              >
                <p className="st">{offer.title}</p>
                <p className="sm">{hoursText(offer.start_time, offer.end_time).replace(/^all day$/, "All day")}</p>
              </div>
            )),
          )}
          {rows.length === 0 ? (
            <p className="p mu" style={{ gridColumn: "1 / 8", gridRow: "2" }}>
              No offers this week. Add one and it shows here and in the app.
            </p>
          ) : null}
        </div>
      </div>
      {clash && allowed !== clashKey ? (
        <div
          className="card"
          style={{ padding: "20px", display: "flex", flexWrap: "wrap", gap: "16px", alignItems: "center" }}
        >
          <div style={{ flex: "1 1 320px" }}>
            <h2 className="st">
              {clash.a.title} and {clash.b.title} overlap today
            </h2>
            <p className="p mu">Both apply {clash.window}. Extra stamps never add up: the bigger offer counts.</p>
          </div>
          <Button variant="secondary" size="md" onClick={() => setAllowed(clashKey)}>
            Allow both
          </Button>
          {toPause ? (
            <Button variant="ghost" size="md" onClick={() => void toggle(toPause, false)}>
              Pause {toPause.title.charAt(0).toLowerCase() + toPause.title.slice(1)}
            </Button>
          ) : null}
        </div>
      ) : null}
      {error ? (
        <p className="aviso sm" role="alert">
          {error}
        </p>
      ) : null}
      {offers.length ? (
        <div className="tw">
          <table className="tb" style={{ minWidth: "900px" }}>
            <thead>
              <tr>
                <th scope="col" style={{ width: "26%" }}>
                  Offer
                </th>
                <th scope="col" style={{ width: "20%" }}>
                  When
                </th>
                <th scope="col" style={{ width: "16%" }}>
                  Who
                </th>
                <th scope="col" style={{ width: "16%" }}>
                  Limit
                </th>
                <th scope="col" style={{ width: "22%" }}>
                  On
                </th>
              </tr>
            </thead>
            <tbody>
              {offers.map((offer) => {
                const status = offerStatus(offer, now);
                return (
                  <tr key={offer.id}>
                    <th scope="row">
                      <span style={{ display: "block" }}>{offer.title}</span>
                      <span className="sm mu" style={{ display: "block", fontWeight: "400" }}>
                        {offer.message}
                      </span>
                    </th>
                    <td>{whenText(offer)}</td>
                    <td>Everyone</td>
                    <td>{offer.kind === "message" ? "—" : limitText(offer.daily_limit)}</td>
                    <td>
                      <label style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        <input
                          className="sw"
                          type="checkbox"
                          role="switch"
                          aria-label={offer.title}
                          checked={offer.active}
                          disabled={status === "Ended"}
                          onChange={(e) => void toggle(offer, e.target.checked)}
                        />
                        <span className="sm">{status}</span>
                      </label>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
    </>
  );
}
