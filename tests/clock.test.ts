import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type Punch,
  csvCell,
  distanceMetres,
  geofenceFor,
  googleCalendarLink,
  missedBreak,
  sessionsFrom,
  shiftsCalendar,
  suggestedBreakMinutes,
} from "../src/lib/clock";

const punch = (kind: Punch["kind"], at: string, extra: Partial<Punch> = {}): Punch => ({
  id: crypto.randomUUID(),
  staffId: "s1",
  kind,
  at,
  source: "app",
  geofence: "inside",
  distanceM: 10,
  breakMinutes: null,
  shiftId: "shift-1",
  reason: null,
  edited: false,
  ...extra,
});

describe("time clock rules (docs/clock-in-requirements.md)", () => {
  it("turns punches into a session with unpaid breaks taken off", () => {
    const [session] = sessionsFrom([
      punch("clock_in", "2026-12-23T07:00:00Z"),
      punch("break_start", "2026-12-23T11:00:00Z"),
      punch("break_end", "2026-12-23T11:30:00Z"),
      punch("clock_out", "2026-12-23T15:00:00Z"),
    ]);
    assert.ok(session);
    assert.equal(session.breakMinutes, 30);
    assert.equal(session.workedMinutes, 7.5 * 60);
    assert.equal(session.flags.open, false);
    assert.equal(session.flags.missedBreak, false);
  });

  it("an open session counts up to now, and a break still running too", () => {
    const now = new Date("2026-12-23T10:00:00Z");
    const [session] = sessionsFrom(
      [punch("clock_in", "2026-12-23T07:00:00Z"), punch("break_start", "2026-12-23T09:45:00Z")],
      now,
    );
    assert.equal(session?.flags.open, true);
    assert.equal(session?.breakMinutes, 15);
    assert.equal(session?.workedMinutes, 165);
  });

  it("clocking out on a break closes the break at the same time", () => {
    const [session] = sessionsFrom([
      punch("clock_in", "2026-12-23T07:00:00Z"),
      punch("break_start", "2026-12-23T09:00:00Z"),
      punch("clock_out", "2026-12-23T09:20:00Z"),
    ]);
    assert.equal(session?.breaks[0]?.end, "2026-12-23T09:20:00Z");
    assert.equal(session?.workedMinutes, 120);
  });

  it("flags away, offline, automatic and fixed punches", () => {
    const [session] = sessionsFrom([
      punch("clock_in", "2026-12-23T07:00:00Z", { geofence: "outside", distanceM: 900, source: "offline" }),
      punch("clock_out", "2026-12-23T08:00:00Z", { source: "auto", geofence: "unknown" }),
    ]);
    assert.equal(session?.flags.outside, true);
    assert.equal(session?.flags.offline, true);
    assert.equal(session?.flags.auto, true);
    assert.equal(session?.flags.noLocation, false, "an automatic punch has no reading by design");
  });

  it("follows the Organisation of Working Time Act on breaks", () => {
    assert.equal(missedBreak(4 * 60 + 30, []), false);
    assert.equal(missedBreak(4 * 60 + 31, []), true);
    assert.equal(missedBreak(5 * 60, [{ minutes: 15 }]), false);
    assert.equal(missedBreak(7 * 60, [{ minutes: 15 }]), true);
    assert.equal(missedBreak(7 * 60, [{ minutes: 15 }, { minutes: 15 }]), false);
    assert.equal(missedBreak(7 * 60, [{ minutes: 30 }]), false);
  });

  it("starts a 30 minute timer on a long day and 15 otherwise", () => {
    assert.equal(suggestedBreakMinutes({ shiftMinutes: 8 * 60, workedMinutes: 120, breakTakenMinutes: 0 }), 30);
    assert.equal(suggestedBreakMinutes({ shiftMinutes: 5 * 60, workedMinutes: 120, breakTakenMinutes: 0 }), 15);
    assert.equal(suggestedBreakMinutes({ shiftMinutes: null, workedMinutes: 6 * 60, breakTakenMinutes: 0 }), 30);
    assert.equal(suggestedBreakMinutes({ shiftMinutes: 8 * 60, workedMinutes: 300, breakTakenMinutes: 15 }), 15);
    assert.equal(suggestedBreakMinutes({ shiftMinutes: 8 * 60, workedMinutes: 300, breakTakenMinutes: 30 }), 15);
  });

  it("measures the distance to the shop and decides inside, outside or unknown", () => {
    const shop = { lat: 53.3412, lng: -6.2622, radiusM: 150 };
    // About 111 m north.
    assert.ok(Math.abs(distanceMetres(shop, { lat: 53.3422, lng: -6.2622 }) - 111) <= 2);
    assert.equal(geofenceFor(shop, { lat: 53.3422, lng: -6.2622, accuracyM: 20 }).geofence, "inside");
    assert.equal(geofenceFor(shop, { lat: 53.35, lng: -6.2622, accuracyM: 20 }).geofence, "outside");
    assert.equal(geofenceFor(shop, { lat: 53.35, lng: -6.2622, accuracyM: 2000 }).geofence, "unknown");
    assert.deepEqual(geofenceFor(null, { lat: 1, lng: 1, accuracyM: 5 }), { geofence: "unknown", distanceM: null });
    assert.deepEqual(geofenceFor(shop, null), { geofence: "unknown", distanceM: null });
  });

  it("writes a calendar with stable ids, escaped text and folded lines", () => {
    const ics = shiftsCalendar({
      shop: { name: "Roots", address: "30 Drury Street, Dublin; first floor and a very long line that keeps going on" },
      shifts: [
        {
          id: "abc",
          startsAt: "2026-12-26T07:00:00.000Z",
          endsAt: "2026-12-26T15:00:00.000Z",
          role: "barista",
          updatedAt: "2026-12-20T10:00:00.000Z",
        },
      ],
      now: new Date("2026-12-23T12:00:00Z"),
    });
    assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n"));
    assert.ok(ics.includes("UID:shift-abc@roots-cafe-club"));
    assert.ok(ics.includes("DTSTART:20261226T070000Z"));
    assert.ok(ics.includes("DTEND:20261226T150000Z"));
    assert.ok(ics.includes("SUMMARY:Roots: barista shift"));
    assert.ok(ics.includes("30 Drury Street\\, Dublin\\; first floor"));
    for (const line of ics.split("\r\n")) assert.ok(new TextEncoder().encode(line).length <= 75, line);
    assert.ok(!ics.includes("@roots.ie"), "no emails in the feed");
  });

  it("builds an Add to Google Calendar link and safe CSV cells", () => {
    const link = new URL(
      googleCalendarLink({
        title: "Roots: barista shift",
        startsAt: "2026-12-26T07:00:00Z",
        endsAt: "2026-12-26T15:00:00Z",
        location: "Roots",
      }),
    );
    assert.equal(link.searchParams.get("action"), "TEMPLATE");
    assert.equal(link.searchParams.get("dates"), "20261226T070000Z/20261226T150000Z");
    assert.equal(link.searchParams.get("ctz"), "Europe/Dublin");
    assert.equal(csvCell('Ana "C", barista'), '"Ana ""C"", barista"');
    assert.equal(csvCell(null), "");
    assert.equal(csvCell(15), "15");
  });
});
