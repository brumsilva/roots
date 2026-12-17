import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { ProgramChange } from "../src/lib/types";
import { type TestDatabase, useTestDatabase } from "./support";

let database: TestDatabase;
let db: typeof import("../src/server/db");
let loyalty: typeof import("../src/server/loyalty");
let sync: typeof import("../src/server/wallet-sync");
let wallet: typeof import("../src/server/wallet");

before(async () => {
  database = await useTestDatabase();
  db = await import("../src/server/db");
  loyalty = await import("../src/server/loyalty");
  sync = await import("../src/server/wallet-sync");
  wallet = await import("../src/server/wallet");
});
after(async () => {
  await db.closePool();
  await database.drop();
});

let n = 0;
async function cardWithStamps() {
  n++;
  const staff = await db.queryOne<{ id: string }>(
    `INSERT INTO staff (email, password_hash) VALUES ($1, 'x:y') RETURNING id`,
    [`w${n}-${Date.now()}@roots.ie`],
  );
  const customer = await loyalty.registerCustomer({
    firstName: "Niamh",
    lastName: "Kelly",
    email: `n${n}-${Date.now()}@x.ie`,
    phone: `+35386${String(1000000 + n * 13 + (Date.now() % 1000)).slice(-7)}`,
    password: "password123",
    locationOptIn: false,
    marketingOptIn: false,
  });
  await loyalty.recordPurchase({ code: customer.memberCode, items: { coffee: 3 }, staffId: staff!.id });
  return customer;
}

const queueRow = (memberId: string) =>
  db.queryOne<{ version: number; attempts: number; next_attempt_at: string; locked_until: string | null }>(
    `SELECT version, attempts, next_attempt_at, locked_until FROM wallet_sync_queue WHERE member_id = $1`,
    [memberId],
  );

describe("§4.4 Wallet queue", () => {
  it("is inert without environment variables", () => {
    assert.deepEqual(wallet.walletAvailability(), { apple: false, appleHosted: false, google: false });
  });

  it("syncs the current balance and deletes the job", async () => {
    const { memberId } = await cardWithStamps();
    const seen: string[] = [];
    const provider = {
      name: "fake",
      available: () => true,
      sync: async (m: { id: string; programs: { id: string; balance: number }[] }) => {
        if (m.id === memberId) seen.push(wallet.passValue(m.programs[0] as never));
      },
    };
    await sync.processWalletQueue({ providers: [provider] });
    assert.deepEqual(seen, ["3 of 10"]);
    assert.equal(await queueRow(memberId), undefined);
  });

  it("syncs again when a new sale arrives mid-sync", async () => {
    const { memberId } = await cardWithStamps();
    let calls = 0;
    const provider = {
      name: "fake",
      available: () => true,
      sync: async (m: { id: string }) => {
        if (m.id !== memberId) return;
        calls++;
        if (calls === 1)
          await db.query(`UPDATE wallet_sync_queue SET version = version + 1 WHERE member_id = $1`, [memberId]);
      },
    };
    await sync.processWalletQueue({ providers: [provider] });
    assert.equal(calls, 2);
    assert.equal(await queueRow(memberId), undefined);
  });

  it("backs off after a failure and drops the job after 10 attempts", async () => {
    const { memberId } = await cardWithStamps();
    const failing = {
      name: "fail",
      available: () => true,
      sync: async () => {
        throw new Error("boom");
      },
    };
    const original = console.error;
    console.error = () => {};
    try {
      await sync.processWalletQueue({ providers: [failing] });
      const row = await queueRow(memberId);
      assert.equal(row?.attempts, 1);
      assert.equal(row?.locked_until, null);
      const wait = (Date.parse(row!.next_attempt_at) - Date.now()) / 1000;
      assert.ok(wait > 20 && wait <= 31, `waited ${wait}s`);

      await db.query(`UPDATE wallet_sync_queue SET attempts = 9, next_attempt_at = now() WHERE member_id = $1`, [
        memberId,
      ]);
      await sync.processWalletQueue({ providers: [failing] });
      assert.equal(await queueRow(memberId), undefined);
    } finally {
      console.error = original;
    }
  });

  it("computes the backoff", () => {
    assert.deepEqual([1, 2, 3, 8, 20].map(sync.backoffSeconds), [30, 60, 120, 3600, 3600]);
  });
});

describe("stamp push copy", () => {
  const change = (over: Partial<ProgramChange>): ProgramChange => ({
    id: "coffee",
    name: "Coffee",
    itemName: "coffee",
    reward: "1 regular coffee, free",
    stampsRequired: 10,
    balance: 7,
    ready: 0,
    progress: 7,
    redeemed: 0,
    previousBalance: 6,
    added: 1,
    ...over,
  });
  it("announces a new stamp", async () => {
    const { stampPushCopy } = await import("../src/server/push-copy");
    assert.deepEqual(stampPushCopy([change({})]), {
      title: "New Roots stamp!",
      body: "Your card now has 7 stamps. Tap to see your progress.",
    });
  });
  it("announces a full card", async () => {
    const { stampPushCopy } = await import("../src/server/push-copy");
    const copy = stampPushCopy([change({ balance: 10, ready: 1, progress: 0, previousBalance: 9 })]);
    assert.equal(copy.title, "Your free coffee is ready");
  });
});
