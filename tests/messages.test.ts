import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { limitsText, quietAtTime, quietError } from "../src/lib/messages";

describe("message limits (PainelAjustes, PainelNotificacoes)", () => {
  const night = { quietFrom: "21:00", quietUntil: "08:00" };

  it("handles quiet hours that cross midnight, and ones that don't", () => {
    assert.equal(quietAtTime("20:59", night), false);
    assert.equal(quietAtTime("21:00", night), true);
    assert.equal(quietAtTime("03:00", night), true);
    assert.equal(quietAtTime("08:00", night), false);
    const lunch = { quietFrom: "12:00", quietUntil: "14:00" };
    assert.equal(quietAtTime("13:00", lunch), true);
    assert.equal(quietAtTime("14:00", lunch), false);
    assert.equal(quietAtTime("03:00", { quietFrom: "09:00", quietUntil: "09:00" }), false);
  });

  it("says the limits the way the owner set them", () => {
    assert.equal(quietError(night), "Pick a time between 8am and 9pm.");
    assert.equal(limitsText(2, night), "Nobody gets more than 2 a week, or anything between 9pm and 8am.");
    assert.equal(limitsText(0, { quietFrom: "08:00", quietUntil: "08:00" }), "Nobody gets offers right now.");
  });
});
