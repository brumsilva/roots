import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cardFilled, cardState } from "../src/lib/card-math";
import { normalizePhone, phoneSchema } from "../src/lib/phone";

describe("INV-03 card maths", () => {
  it("splits a balance into ready rewards and progress", () => {
    assert.deepEqual(cardState(0, 10), { ready: 0, progress: 0 });
    assert.deepEqual(cardState(7, 10), { ready: 0, progress: 7 });
    assert.deepEqual(cardState(10, 10), { ready: 1, progress: 0 });
    assert.deepEqual(cardState(12, 10), { ready: 1, progress: 2 });
    assert.deepEqual(cardState(21, 7), { ready: 3, progress: 0 });
  });

  it("shows a negative balance as an empty card", () => {
    assert.deepEqual(cardState(-3, 10), { ready: 0, progress: 0 });
  });

  it("detects when a card fills", () => {
    assert.equal(cardFilled(9, 10, 10), true);
    assert.equal(cardFilled(10, 11, 10), false);
    assert.equal(cardFilled(5, 13, 6), true);
  });
});

describe("§4.1 phone numbers", () => {
  const cases: [string, string | null][] = [
    ["0871234567", "+353871234567"],
    ["087 123 4567", "+353871234567"],
    ["(087) 123-4567", "+353871234567"],
    ["353871234567", "+353871234567"],
    ["00353871234567", "+353871234567"],
    ["+447700900123", "+447700900123"],
    ["+0123", null],
    ["12345", null],
    ["", null],
  ];
  for (const [input, expected] of cases) {
    it(`${JSON.stringify(input)} → ${expected}`, () => {
      assert.equal(normalizePhone(input), expected);
    });
  }

  it("gives an actionable message", () => {
    const result = phoneSchema.safeParse("12");
    assert.equal(result.success, false);
    assert.match(result.error!.issues[0]!.message, /Enter a mobile number/);
  });
});
