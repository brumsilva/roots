import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { aloneText, lastSeen, rotaTicks, shiftBars, teamLine } from "../src/lib/team";

describe("rota helpers (PainelEquipe)", () => {
  const shifts = [
    { who: "Ana C.", starts: "07:00", ends: "15:00" },
    { who: "Davi O.", starts: "07:00", ends: "13:00" },
    { who: "Júlia M.", starts: "09:00", ends: "17:00" },
  ];

  it("places bars as a share of the opening hours, clamped to them", () => {
    assert.deepEqual(shiftBars(shifts, "07:00", "17:00"), [
      { who: "Ana C.", left: 0, width: 80 },
      { who: "Davi O.", left: 0, width: 60 },
      { who: "Júlia M.", left: 20, width: 80 },
    ]);
    assert.deepEqual(shiftBars([{ who: "Early", starts: "05:00", ends: "08:00" }], "07:00", "17:00"), [
      { who: "Early", left: 0, width: 10 },
    ]);
    assert.deepEqual(rotaTicks("07:00", "17:00"), ["7am", "12pm", "5pm"]);
  });

  it("finds the first stretch when someone is on their own", () => {
    assert.equal(aloneText(shifts, "07:00", "17:00"), "From 3pm to 5pm Júlia M. is alone.");
    assert.equal(aloneText(shifts.slice(0, 2), "07:00", "13:00"), "Nobody is on their own today.");
    assert.equal(aloneText([], "07:00", "17:00"), "No shifts today.");
  });

  it("says when someone was last seen", () => {
    const now = new Date("2026-12-17T12:00:00Z");
    assert.equal(lastSeen(null, now, false, ""), "Not yet");
    assert.equal(lastSeen("2026-12-17T11:59:30Z", now, true, ""), "Now");
    assert.equal(lastSeen("2026-12-17T11:48:00Z", now, true, ""), "12 min ago");
    assert.equal(lastSeen("2026-12-17T10:30:00Z", now, true, ""), "1 h ago");
    assert.equal(lastSeen("2026-12-12T10:30:00Z", now, false, "12 Dec"), "12 Dec");
    assert.equal(teamLine(5, 3), "Five people, three roles.");
    assert.equal(teamLine(1, 1), "One person, one role.");
  });
});
