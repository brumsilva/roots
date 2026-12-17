import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { daysText, hoursText, overlapToday, weekBars, weekOf } from "../src/lib/offers";
import type { Promotion } from "../src/lib/types";

const offer = (overrides: Partial<Promotion>): Promotion => ({
  id: crypto.randomUUID(),
  title: "Offer",
  message: "",
  starts_at: null,
  ends_at: null,
  active: true,
  created_at: "2026-12-01T00:00:00Z",
  ...overrides,
});

describe("offer helpers", () => {
  it("describes days and hours", () => {
    assert.equal(daysText([2, 4]), "Tue and Thu");
    assert.equal(daysText([1, 2, 3, 4, 5]), "Mon to Fri");
    assert.equal(daysText([1, 2, 3, 6]), "Mon to Wed and Sat");
    assert.equal(daysText([]), "Every day");
    assert.equal(hoursText("14:00", "17:00"), "2pm to 5pm");
    assert.equal(hoursText("07:30", null), "from 7:30am");
  });

  it("lays offers out on the week, Monday first", () => {
    const now = new Date("2026-12-15T10:00:00Z"); // a Tuesday
    const week = weekOf(now);
    assert.equal(week[0], "2026-12-14");
    assert.equal(week[6], "2026-12-20");
    assert.deepEqual(weekBars(offer({ days: [2, 4] }), week), [
      [1, 1],
      [3, 3],
    ]);
    assert.deepEqual(weekBars(offer({ starts_at: "2026-12-15T00:00:00Z", ends_at: "2026-12-20T00:00:00Z" }), week), [
      [1, 5],
    ]);
  });

  it("finds two offers that meet today", () => {
    const now = new Date("2026-12-15T10:00:00Z");
    const double = offer({ title: "Double", days: [2, 4], start_time: "14:00", end_time: "17:00" });
    const pair = offer({ title: "Pair" });
    const morning = offer({ title: "Morning", start_time: "08:00", end_time: "11:00" });
    assert.equal(overlapToday([double, pair], now)?.window, "from 2pm to 5pm");
    assert.equal(overlapToday([double, morning], now), null);
  });
});
