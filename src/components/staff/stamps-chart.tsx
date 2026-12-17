"use client";

import { useState } from "react";

const dayLabel = (date: string) =>
  new Intl.DateTimeFormat("en-IE", { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" }).format(
    new Date(`${date}T12:00:00Z`),
  );

/** PainelGeral "Stamps per day": 14 bars; hover, focus or tap shows the day. */
export function StampsChart({ days }: { days: { date: string; stamps: number }[] }) {
  const [index, setIndex] = useState(days.length - 1);
  const max = Math.max(10, ...days.map((d) => d.stamps));
  const current = days[index];
  return (
    <div className="card" style={{ padding: "20px" }}>
      {current ? (
        <p className="p" aria-live="polite">
          <span className="tt num">
            {current.stamps} stamp{current.stamps === 1 ? "" : "s"}
          </span>{" "}
          <span className="mu">
            {dayLabel(current.date)}
            {index === days.length - 1 ? ", so far" : ""}
          </span>
        </p>
      ) : null}
      <div style={{ height: "240px", marginTop: "16px", display: "flex", borderBottom: "2px solid var(--ink)" }}>
        {days.map((day, i) => (
          <button
            key={day.date}
            className="bar"
            type="button"
            aria-label={`${dayLabel(day.date)}: ${day.stamps} stamps`}
            aria-pressed={i === index}
            onMouseEnter={() => setIndex(i)}
            onFocus={() => setIndex(i)}
            onClick={() => setIndex(i)}
          >
            <span style={{ height: `${(day.stamps / max) * 100}%` }} />
          </button>
        ))}
      </div>
      <div className="sm mu num" style={{ display: "flex", marginTop: "8px" }} aria-hidden="true">
        {days.map((day) => (
          <span key={day.date} style={{ flex: "1 1 0", textAlign: "center" }}>
            {Number(day.date.slice(8))}
          </span>
        ))}
      </div>
    </div>
  );
}
