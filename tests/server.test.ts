import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { type TestDatabase, useTestDatabase } from "./support";

let database: TestDatabase;
let db: typeof import("../src/server/db");
let loyalty: typeof import("../src/server/loyalty");
let rateLimit: typeof import("../src/server/rate-limit");
let passwords: typeof import("../src/server/passwords");
let errors: typeof import("../src/server/api-errors");

before(async () => {
  database = await useTestDatabase();
  db = await import("../src/server/db");
  loyalty = await import("../src/server/loyalty");
  rateLimit = await import("../src/server/rate-limit");
  passwords = await import("../src/server/passwords");
  errors = await import("../src/server/api-errors");
});

after(async () => {
  await db.closePool();
  await database.drop();
});

let counter = 0;
const unique = () => `${Date.now().toString(36)}${(counter++).toString(36)}`;

async function createStaff(role: "owner" | "manager" | "barista" = "barista", name = "Aoife Byrne") {
  const row = await db.queryOne<{ id: string }>(
    `INSERT INTO staff (email, password_hash, role, name) VALUES ($1, $2, $3, $4) RETURNING id`,
    [`staff-${unique()}@roots.ie`, await passwords.hashPassword("staff-password"), role, name],
  );
  assert.ok(row);
  return row.id;
}

async function createCustomer(overrides: Partial<import("../src/server/loyalty").RegisterInput> = {}) {
  const id = unique();
  const digits = String(800_000_000 + counter * 7919).slice(-8);
  return loyalty.registerCustomer({
    firstName: "Marina",
    lastName: "Souza",
    email: `marina-${id}@example.ie`,
    phone: `+3538${digits}`,
    password: "correct horse battery",
    locationOptIn: false,
    marketingOptIn: false,
    ...overrides,
  });
}

const balanceOf = (programs: { id: string; balance: number }[], id: string) =>
  programs.find((program) => program.id === id)?.balance;

async function expectDomainError(promise: Promise<unknown>, code: string) {
  await assert.rejects(promise, (error: unknown) => {
    assert.ok(errors.isDomainError(error), `expected DomainError ${code}, got ${String(error)}`);
    assert.equal(error.code, code);
    return true;
  });
}

describe("programs (§1.2)", () => {
  it("seeds coffee, bowl and sandwich in order", async () => {
    const programs = await loyalty.listActivePrograms();
    assert.deepEqual(
      programs.map((p) => [p.id, p.stampsRequired]),
      [
        ["coffee", 10],
        ["bowl", 7],
        ["sandwich", 6],
      ],
    );
  });
});

describe("INV-01 the ledger only grows", () => {
  it("rejects UPDATE and DELETE on loyalty_events", async () => {
    const staffId = await createStaff();
    const { memberCode } = await createCustomer();
    await loyalty.recordPurchase({ code: memberCode, items: { coffee: 1 }, staffId });
    await assert.rejects(db.query(`UPDATE loyalty_events SET stamps_delta = 5`), /append-only/);
    await assert.rejects(db.query(`DELETE FROM loyalty_events`), /append-only/);
  });

  it("records a correction as a new adjustment event with its reason", async () => {
    const staffId = await createStaff("manager");
    const { memberCode, memberId } = await createCustomer();
    await loyalty.recordPurchase({ code: memberCode, items: { coffee: 3 }, staffId });
    const { result } = await loyalty.recordAdjustment({
      code: memberCode,
      program: "coffee",
      delta: -1,
      note: "Scanner failed, receipt checked",
      staffId,
    });
    assert.equal(result.balance, 2);
    const events = await loyalty.memberHistory(memberId, 10);
    assert.equal(events.length, 2);
    assert.equal(events[0]?.event_type, "adjustment");
    assert.equal(events[0]?.note, "Scanner failed, receipt checked");
  });
});

describe("INV-02 and INV-03 derived balances", () => {
  it("rolls extra stamps over to the next card", async () => {
    const staffId = await createStaff();
    const { memberCode } = await createCustomer();
    await loyalty.recordPurchase({ code: memberCode, items: { coffee: 12 }, staffId });
    const { programs } = await loyalty.recordPurchase({ code: memberCode, items: { bowl: 3 }, staffId });
    const coffee = programs.find((p) => p.id === "coffee");
    assert.deepEqual(
      { balance: coffee?.balance, ready: coffee?.ready, progress: coffee?.progress },
      { balance: 12, ready: 1, progress: 2 },
    );
    assert.equal(balanceOf(programs, "bowl"), 3);
    assert.equal(balanceOf(programs, "sandwich"), 0);
  });
});

describe("INV-04 and INV-05 redemptions", () => {
  it("needs a full card and takes exactly one card's worth", async () => {
    const staffId = await createStaff();
    const { memberCode, memberId } = await createCustomer();
    await loyalty.recordPurchase({ code: memberCode, items: { sandwich: 5 }, staffId });
    await expectDomainError(
      loyalty.recordRedemption({ code: memberCode, program: "sandwich", staffId }),
      "REWARD_NOT_AVAILABLE",
    );
    await loyalty.recordPurchase({ code: memberCode, items: { sandwich: 2 }, staffId });
    const { result } = await loyalty.recordRedemption({ code: memberCode, program: "sandwich", staffId });
    assert.equal(result.program.balance, 1);
    assert.equal(result.program.redeemed, 1);
    const [latest] = await loyalty.memberHistory(memberId, 1);
    assert.equal(latest?.stamps_delta, -6);
    assert.equal(latest?.note, "Redeemed: 1 small açaí, free");
  });

  it("redeeming one card leaves the others alone", async () => {
    const staffId = await createStaff();
    const { memberCode } = await createCustomer();
    await loyalty.recordPurchase({ code: memberCode, items: { coffee: 10, bowl: 4 }, staffId });
    const { result } = await loyalty.recordRedemption({ code: memberCode, staffId });
    assert.equal(balanceOf(result.programs, "coffee"), 0);
    assert.equal(balanceOf(result.programs, "bowl"), 4);
  });

  it("never lets an adjustment take a balance below zero", async () => {
    const staffId = await createStaff("owner");
    const { memberCode } = await createCustomer();
    await loyalty.recordPurchase({ code: memberCode, items: { bowl: 1 }, staffId });
    await expectDomainError(
      loyalty.recordAdjustment({ code: memberCode, program: "bowl", delta: -2, note: "Too many", staffId }),
      "NEGATIVE_BALANCE",
    );
  });
});

describe("INV-06 purchases", () => {
  it("writes one event per program with the counter note", async () => {
    const staffId = await createStaff();
    const { memberCode, memberId } = await createCustomer();
    const { result } = await loyalty.recordPurchase({ code: memberCode, items: { coffee: 6, bowl: 3 }, staffId });
    const events = await loyalty.memberHistory(memberId, 10);
    assert.deepEqual(events.map((event) => event.note).sort(), [
      "3 × açaí bowl from the counter",
      "6 × coffee from the counter",
    ]);
    assert.equal(result.awarded, 6);
    assert.equal(result.balance, 6);
    assert.equal(result.rewardStamps, 10);
    assert.deepEqual(result.filled, []);
  });

  it("reports filled cards and keeps the legacy coffee fields", async () => {
    const staffId = await createStaff();
    const { memberCode } = await createCustomer();
    await loyalty.recordPurchase({ code: memberCode, items: { coffee: 9 }, staffId });
    const { result } = await loyalty.recordPurchase({ code: memberCode, quantity: 1, staffId });
    assert.deepEqual(result.filled, ["coffee"]);
    assert.equal(result.rewardUnlocked, true);
    assert.equal(result.rewardReady, true);
    const coffee = result.programs.find((p) => p.id === "coffee");
    assert.deepEqual([coffee?.previousBalance, coffee?.added, coffee?.balance], [9, 1, 10]);
  });

  it("accepts 1 to 20 items and known programs only", async () => {
    const staffId = await createStaff();
    const { memberCode } = await createCustomer();
    await expectDomainError(
      loyalty.recordPurchase({ code: memberCode, items: { coffee: 0 }, staffId }),
      "NOTHING_TO_ADD",
    );
    await expectDomainError(
      loyalty.recordPurchase({ code: memberCode, items: { coffee: 15, bowl: 6 }, staffId }),
      "TOO_MANY_ITEMS",
    );
    await expectDomainError(
      loyalty.recordPurchase({ code: memberCode, items: { tea: 1 }, staffId }),
      "UNKNOWN_PROGRAM",
    );
    await expectDomainError(
      loyalty.recordPurchase({ code: "nope", items: { coffee: 1 }, staffId }),
      "MEMBER_NOT_FOUND",
    );
  });
});

describe("INV-07 idempotency", () => {
  it("replays the same key without writing twice", async () => {
    const staffId = await createStaff();
    const { memberCode, memberId } = await createCustomer();
    const idempotencyKey = `sale-${unique()}`;
    const first = await loyalty.recordPurchase({
      code: memberCode,
      items: { coffee: 6, bowl: 3 },
      staffId,
      idempotencyKey,
    });
    const second = await loyalty.recordPurchase({
      code: memberCode,
      items: { coffee: 6, bowl: 3 },
      staffId,
      idempotencyKey,
    });
    assert.equal(first.replayed, false);
    assert.equal(second.replayed, true);
    assert.equal(second.result.balance, 6);
    assert.equal(balanceOf(second.result.programs, "bowl"), 3);
    assert.equal((await loyalty.memberHistory(memberId, 10)).length, 2);
  });

  it("answers a replayed redemption with the current balance", async () => {
    const staffId = await createStaff();
    const { memberCode } = await createCustomer();
    await loyalty.recordPurchase({ code: memberCode, items: { coffee: 10 }, staffId });
    const idempotencyKey = `redeem-${unique()}`;
    await loyalty.recordRedemption({ code: memberCode, staffId, idempotencyKey });
    const again = await loyalty.recordRedemption({ code: memberCode, staffId, idempotencyKey });
    assert.equal(again.replayed, true);
    assert.equal(again.result.balance, 0);
  });

  it("rejects the same key with different data", async () => {
    const staffId = await createStaff();
    const a = await createCustomer();
    const b = await createCustomer();
    const idempotencyKey = `sale-${unique()}`;
    await loyalty.recordPurchase({ code: a.memberCode, items: { coffee: 1 }, staffId, idempotencyKey });
    await expectDomainError(
      loyalty.recordPurchase({ code: a.memberCode, items: { coffee: 2 }, staffId, idempotencyKey }),
      "IDEMPOTENCY_CONFLICT",
    );
    await expectDomainError(
      loyalty.recordPurchase({ code: a.memberCode, items: { coffee: 1, bowl: 1 }, staffId, idempotencyKey }),
      "IDEMPOTENCY_CONFLICT",
    );
    await expectDomainError(
      loyalty.recordPurchase({ code: b.memberCode, items: { coffee: 1 }, staffId, idempotencyKey }),
      "IDEMPOTENCY_CONFLICT",
    );
  });

  it("gives every row a random key when there is no header", async () => {
    const staffId = await createStaff();
    const { memberCode, memberId } = await createCustomer();
    await loyalty.recordPurchase({ code: memberCode, items: { coffee: 1 }, staffId });
    await loyalty.recordPurchase({ code: memberCode, items: { coffee: 1 }, staffId });
    const keys = await db.query<{ idempotency_key: string }>(
      `SELECT idempotency_key FROM loyalty_events WHERE member_id = $1`,
      [memberId],
    );
    assert.equal(new Set(keys.map((row) => row.idempotency_key)).size, 2);
  });
});

describe("INV-08 concurrency", () => {
  it("counts every concurrent purchase", async () => {
    const staffId = await createStaff();
    const { memberCode } = await createCustomer();
    await Promise.all(
      Array.from({ length: 10 }, () => loyalty.recordPurchase({ code: memberCode, items: { coffee: 1 }, staffId })),
    );
    const { result } = await loyalty.recordPurchase({ code: memberCode, items: { bowl: 1 }, staffId });
    assert.equal(result.balance, 10);
  });

  it("lets only one of two concurrent redemptions through", async () => {
    const staffId = await createStaff();
    const { memberCode } = await createCustomer();
    await loyalty.recordPurchase({ code: memberCode, items: { coffee: 10 }, staffId });
    const results = await Promise.allSettled([
      loyalty.recordRedemption({ code: memberCode, staffId }),
      loyalty.recordRedemption({ code: memberCode, staffId }),
    ]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    const rejected = results.find((r) => r.status === "rejected");
    assert.ok(rejected && errors.isDomainError(rejected.reason, "REWARD_NOT_AVAILABLE"));
  });
});

describe("INV-09 the Wallet queue", () => {
  it("enqueues in the stamp transaction and collapses repeated sales", async () => {
    const staffId = await createStaff();
    const { memberCode, memberId } = await createCustomer();
    await loyalty.recordPurchase({ code: memberCode, items: { coffee: 1 }, staffId });
    await loyalty.recordPurchase({ code: memberCode, items: { coffee: 1 }, staffId });
    const rows = await db.query<{ version: number }>(`SELECT version FROM wallet_sync_queue WHERE member_id = $1`, [
      memberId,
    ]);
    assert.deepEqual(rows, [{ version: 2 }]);
  });

  it("enqueues nothing when the write fails", async () => {
    const staffId = await createStaff();
    const { memberCode, memberId } = await createCustomer();
    await assert.rejects(loyalty.recordRedemption({ code: memberCode, staffId }));
    const rows = await db.query(`SELECT 1 FROM wallet_sync_queue WHERE member_id = $1`, [memberId]);
    assert.equal(rows.length, 0);
  });
});

describe("INV-10 opt-ins", () => {
  it("start off and can be changed separately", async () => {
    const { accountId } = await createCustomer();
    const profile = await loyalty.getCustomerProfile(accountId);
    assert.equal(profile?.member.marketing_opt_in, false);
    assert.equal(profile?.member.location_opt_in, false);
    const updated = await loyalty.updateCustomerProfile(accountId, {
      firstName: "Marina",
      lastName: "Souza",
      gender: null,
      phone: profile!.phone,
      marketingOptIn: true,
      locationOptIn: false,
    });
    assert.equal(updated.member.marketing_opt_in, true);
    assert.equal(updated.member.location_opt_in, false);
  });

  it("queues a Wallet update when the location choice changes", async () => {
    const { accountId, memberId } = await createCustomer();
    const profile = await loyalty.getCustomerProfile(accountId);
    await loyalty.updateCustomerProfile(accountId, {
      firstName: "Marina",
      lastName: "Souza",
      gender: "female",
      phone: profile!.phone,
      marketingOptIn: false,
      locationOptIn: true,
    });
    const rows = await db.query(`SELECT 1 FROM wallet_sync_queue WHERE member_id = $1`, [memberId]);
    assert.equal(rows.length, 1);
  });

  it("keeps the card push choice unless the request sends it (older apps omit it)", async () => {
    const { accountId } = await createCustomer();
    const profile = await loyalty.getCustomerProfile(accountId);
    assert.equal(profile?.member.card_push_opt_in, true);
    const base = {
      firstName: "Marina",
      lastName: "Souza",
      gender: null,
      phone: profile!.phone,
      marketingOptIn: false,
      locationOptIn: false,
    };
    const off = await loyalty.updateCustomerProfile(accountId, { ...base, cardPushOptIn: false });
    assert.equal(off.member.card_push_opt_in, false);
    const legacy = await loyalty.updateCustomerProfile(accountId, base);
    assert.equal(legacy.member.card_push_opt_in, false);
  });
});

describe("accounts", () => {
  it("rejects a duplicate email or phone with the field", async () => {
    const first = await createCustomer();
    const profile = await loyalty.getCustomerProfile(first.accountId);
    await expectDomainError(createCustomer({ email: first.email }), "EMAIL_TAKEN");
    await expectDomainError(createCustomer({ phone: profile!.phone }), "PHONE_TAKEN");
  });

  it("claims a legacy anonymous card once", async () => {
    const card = await db.queryOne<{ member_code: string }>(
      `INSERT INTO members (member_code) VALUES ($1) RETURNING member_code`,
      [loyalty.newMemberCode()],
    );
    const claimed = await createCustomer({ claimMemberCode: card!.member_code });
    assert.equal(claimed.memberCode, card!.member_code);
    await expectDomainError(createCustomer({ claimMemberCode: card!.member_code }), "CARD_CLAIM_FAILED");
  });

  it("changes the password only with the current one", async () => {
    const { accountId, email } = await createCustomer();
    await expectDomainError(
      loyalty.changeCustomerPassword(accountId, "wrong one", "new password 1"),
      "WRONG_CURRENT_PASSWORD",
    );
    await loyalty.changeCustomerPassword(accountId, "correct horse battery", "new password 1");
    assert.ok(await loyalty.authenticateCustomer(email, "new password 1"));
    assert.equal(await loyalty.authenticateCustomer(email, "correct horse battery"), null);
  });
});

describe("INV-11 account deletion", () => {
  it("needs the password, closes the card and keeps anonymous events", async () => {
    const staffId = await createStaff();
    const { accountId, memberCode, memberId } = await createCustomer({ marketingOptIn: true });
    await loyalty.recordPurchase({ code: memberCode, items: { coffee: 2 }, staffId });
    await loyalty.registerPushToken(accountId, "A".repeat(64));

    await expectDomainError(loyalty.deleteCustomerAccount(accountId, "nope"), "WRONG_PASSWORD");
    await loyalty.deleteCustomerAccount(accountId, "correct horse battery");

    const member = await db.queryOne<{
      member_code: string;
      account_id: string | null;
      marketing_opt_in: boolean;
      closed_at: string | null;
    }>(`SELECT member_code, account_id, marketing_opt_in, closed_at FROM members WHERE id = $1`, [memberId]);
    assert.match(member!.member_code, /^closed-/);
    assert.equal(member!.account_id, null);
    assert.equal(member!.marketing_opt_in, false);
    assert.ok(member!.closed_at);
    assert.equal((await loyalty.memberHistory(memberId, 10)).length, 1);
    assert.equal((await db.query(`SELECT 1 FROM customer_push_devices WHERE member_id = $1`, [memberId])).length, 0);
    assert.equal(await loyalty.findOpenMemberByCode(memberCode), undefined);
    await expectDomainError(
      loyalty.recordPurchase({ code: memberCode, items: { coffee: 1 }, staffId }),
      "MEMBER_NOT_FOUND",
    );
  });
});

describe("INV-12 data export", () => {
  it("returns the account, choices, cards and history", async () => {
    const staffId = await createStaff();
    const { accountId, memberCode } = await createCustomer();
    await loyalty.recordPurchase({ code: memberCode, items: { bowl: 2 }, staffId });
    const data = await loyalty.exportCustomerData(accountId);
    assert.deepEqual(Object.keys(data).sort(), ["account", "cards", "choices", "exportedAt", "history"]);
    assert.equal(data.cards.length, 3);
    assert.equal(data.history.length, 1);
    assert.equal(data.account.member_code, memberCode);
  });
});

describe("INV-13 privacy at the counter", () => {
  it("shows first name and last initial, never the email", async () => {
    const { memberCode } = await createCustomer({ firstName: "Ana", lastName: "teixeira" });
    const view = await loyalty.staffMemberView(memberCode);
    assert.equal(view.first_name, "Ana");
    assert.equal(view.last_initial, "T.");
    assert.equal("email" in view, false);
    assert.equal("last_name" in view, false);
  });

  it("shows only the first name of whoever served", async () => {
    const staffId = await createStaff("barista", "Ciarán Ó Murchú");
    const { memberCode, memberId } = await createCustomer();
    await loyalty.recordPurchase({ code: memberCode, items: { coffee: 1 }, staffId });
    const [event] = await loyalty.memberHistory(memberId, 1);
    assert.equal(event?.staff_name, "Ciarán");
  });
});

describe("INV-14 staff read from the database", () => {
  it("stops returning a staff member as soon as they are turned off", async () => {
    const staffId = await createStaff("manager");
    assert.equal((await loyalty.getActiveStaff(staffId))?.role, "manager");
    await db.query(`UPDATE staff SET role = 'barista' WHERE id = $1`, [staffId]);
    assert.equal((await loyalty.getActiveStaff(staffId))?.role, "barista");
    await db.query(`UPDATE staff SET active = false WHERE id = $1`, [staffId]);
    assert.equal(await loyalty.getActiveStaff(staffId), null);
  });

  it("creates the first owner from STAFF_EMAIL on first sign-in", async () => {
    process.env.STAFF_EMAIL = "Owner@Roots.ie";
    process.env.STAFF_PASSWORD = "owner-password";
    const result = await loyalty.authenticateStaff("owner@roots.ie", "owner-password");
    assert.ok(result.ok);
    assert.equal(result.ok && result.staff.role, "owner");
    const wrong = await loyalty.authenticateStaff("owner@roots.ie", "nope");
    assert.deepEqual(wrong, { ok: false, reason: "wrong-password" });
  });
});

describe("SEC-03 rate limit", () => {
  it("counts attempts, blocks over the limit and clears on success", async () => {
    const limit = { key: `login:customer:${unique()}@x.ie:1.2.3.4`, max: 3, windowSeconds: 900 };
    for (let attempt = 1; attempt <= 3; attempt++) {
      assert.equal((await rateLimit.consume(limit)).allowed, true);
    }
    const blocked = await rateLimit.consume(limit);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSeconds > 0 && blocked.retryAfterSeconds <= 900);
    await assert.rejects(rateLimit.enforce([limit]), (error: Error & { status?: number }) => {
      assert.equal(error.status, 429);
      assert.match(error.message, /^Too many tries\. Wait 15 minutes and try again\.$/);
      return true;
    });
    await rateLimit.clear([limit.key]);
    assert.equal((await rateLimit.consume(limit)).allowed, true);
  });

  it("starts a new window once the old one has passed", async () => {
    const limit = { key: `register:address:${unique()}`, max: 1, windowSeconds: 1 };
    await rateLimit.consume(limit);
    assert.equal((await rateLimit.consume(limit)).allowed, false);
    await db.query(`UPDATE login_attempts SET window_started_at = now() - interval '2 seconds'`);
    assert.equal((await rateLimit.consume(limit)).allowed, true);
  });

  it("never stores the raw key", async () => {
    const key = `login:staff:secret-${unique()}@roots.ie:9.9.9.9`;
    await rateLimit.consume({ key, max: 10, windowSeconds: 900 });
    const rows = await db.query(`SELECT 1 FROM login_attempts WHERE key = $1`, [key]);
    assert.equal(rows.length, 0);
  });
});

describe("promotions", () => {
  it("shows customers only active offers inside their window", async () => {
    const staffId = await createStaff("manager");
    const now = Date.now();
    const live = await loyalty.createPromotion({ title: `Live ${unique()}`, message: "Now on", active: true }, staffId);
    await loyalty.createPromotion(
      { title: "Later", message: "Soon", active: true, startsAt: new Date(now + 86_400_000).toISOString() },
      staffId,
    );
    await loyalty.createPromotion(
      {
        title: "Over",
        message: "Gone",
        active: true,
        endsAt: new Date(now - 1000).toISOString(),
        startsAt: new Date(now - 86_400_000).toISOString(),
      },
      staffId,
    );
    const paused = await loyalty.createPromotion({ title: "Paused", message: "Off", active: true }, staffId);
    await loyalty.setPromotionActive(paused.id, false);
    const titles = (await loyalty.activePromotions()).map((p) => p.title);
    assert.ok(titles.includes(live.title));
    assert.ok(!titles.includes("Later") && !titles.includes("Over") && !titles.includes("Paused"));
    await expectDomainError(
      loyalty.setPromotionActive("00000000-0000-0000-0000-000000000000", true),
      "PROMOTION_NOT_FOUND",
    );
  });
});

describe("dashboard and customers", () => {
  it("returns 14 days of stamps ending today", async () => {
    const staffId = await createStaff();
    const { memberCode } = await createCustomer();
    await loyalty.recordPurchase({ code: memberCode, items: { coffee: 2, sandwich: 1 }, staffId });
    const dashboard = await loyalty.staffDashboard();
    assert.equal(dashboard.stampsPerDay.length, 14);
    assert.ok((dashboard.stampsPerDay.at(-1)?.stamps ?? 0) >= 3);
    assert.ok(dashboard.summary.visitsToday >= 1);
    assert.equal(dashboard.summary.rewardCostLast30DaysEur, null);
    assert.equal(dashboard.programs.length, 3);
  });

  it("filters customers who are one stamp away and searches by name", async () => {
    const staffId = await createStaff();
    const close = await createCustomer({ firstName: "Close", lastName: `Call${unique()}` });
    await loyalty.recordPurchase({ code: close.memberCode, items: { bowl: 6 }, staffId });
    const far = await createCustomer({ firstName: "Far", lastName: `Away${unique()}` });
    await loyalty.recordPurchase({ code: far.memberCode, items: { bowl: 2 }, staffId });

    const closeIds = (await loyalty.listCustomers("close", undefined)).map((c) => c.id);
    assert.ok(closeIds.includes(close.memberId));
    assert.ok(!closeIds.includes(far.memberId));

    const found = await loyalty.listCustomers("all", "close call");
    assert.deepEqual(
      found.map((c) => c.id),
      [close.memberId],
    );
    assert.equal(found[0]?.visits, 1);

    const detail = await loyalty.customerDetail(close.memberId);
    assert.equal(detail.account.email, close.email);
    assert.equal(detail.history.length, 1);
    assert.equal(detail.wallet, null);
  });
});

describe("password reset (Forgot, NewPassword)", () => {
  let reset: typeof import("../src/server/password-reset");
  before(async () => {
    reset = await import("../src/server/password-reset");
  });

  const linkFor = async (email: string) => {
    const row = await db.queryOne<{ payload: { url: string } }>(
      `SELECT payload FROM email_queue WHERE recipient = $1 AND template = 'password_reset' ORDER BY created_at DESC LIMIT 1`,
      [email],
    );
    return row?.payload.url.split("/reset/")[1];
  };

  it("queues nothing for an unknown email, and says nothing either", async () => {
    await reset.requestPasswordReset("nobody@example.ie", "http://localhost");
    assert.equal(await linkFor("nobody@example.ie"), undefined);
  });

  it("works once, signs out older sessions and stores only the hash", async () => {
    const customer = await createCustomer();
    await reset.requestPasswordReset(customer.email.toUpperCase(), "http://localhost");
    const token = await linkFor(customer.email);
    assert.ok(token);
    assert.equal((await db.query(`SELECT 1 FROM password_resets WHERE token_hash = $1`, [token])).length, 0);
    assert.deepEqual(await reset.peekPasswordReset(token), { email: customer.email });

    await reset.resetPassword(token, "a brand new password");
    const account = await db.queryOne<{ password_hash: string; sessions_valid_after: string }>(
      `SELECT password_hash, sessions_valid_after FROM customer_accounts WHERE id = $1`,
      [customer.accountId],
    );
    assert.ok(await passwords.verifyPassword("a brand new password", account!.password_hash));
    assert.ok(Date.parse(account!.sessions_valid_after) > Date.now() - 60_000);
    await expectDomainError(reset.resetPassword(token, "another password"), "RESET_LINK_EXPIRED");
    assert.equal(await reset.peekPasswordReset(token), null);
  });

  it("only the newest link works, and an expired one is refused", async () => {
    const customer = await createCustomer();
    await reset.requestPasswordReset(customer.email, "http://localhost");
    const first = await linkFor(customer.email);
    await new Promise((resolve) => setTimeout(resolve, 5));
    await reset.requestPasswordReset(customer.email, "http://localhost");
    const second = await linkFor(customer.email);
    assert.notEqual(first, second);
    await expectDomainError(reset.resetPassword(first!, "a brand new password"), "RESET_LINK_EXPIRED");

    await db.query(`UPDATE password_resets SET expires_at = now() - interval '1 second' WHERE account_id = $1`, [
      customer.accountId,
    ]);
    await expectDomainError(reset.resetPassword(second!, "a brand new password"), "RESET_LINK_EXPIRED");
  });
});

describe("products (Cardapio, PainelProduto)", () => {
  let products: typeof import("../src/server/products");
  before(async () => {
    products = await import("../src/server/products");
  });

  it("serves the seeded menu in order, sold out included, allergens empty until confirmed", async () => {
    const list = await products.menu();
    assert.deepEqual(
      list.map((p) => p.slug),
      ["house-acai", "latte", "granola-bowl", "hot-sandwich", "banana-acai"],
    );
    assert.equal(list.find((p) => p.slug === "hot-sandwich")?.soldOut, true);
    assert.equal(list[0]?.priceCents, 990);
    assert.equal(list[0]?.programId, "bowl");
    assert.deepEqual(list[0]?.allergens, []);
  });

  it("creates, edits and takes a product off the menu, recording who changed it", async () => {
    const staffId = await createStaff("manager", "Júlia Costa");
    const created = await products.createProduct(
      {
        name: "Açaí smoothie",
        summary: null,
        description: "",
        priceCents: 650,
        programId: null,
        onMenu: true,
        soldOut: false,
        allergens: ["milk"],
      },
      staffId,
    );
    assert.equal(created.slug, "acai-smoothie");
    assert.deepEqual(created.allergens, ["milk"]);
    const edited = await products.updateProduct(
      created.id,
      { priceCents: 700, programId: "bowl", allergens: ["milk", "nuts"] },
      staffId,
    );
    assert.equal(edited.priceCents, 700);
    assert.equal(edited.programId, "bowl");
    assert.deepEqual(edited.allergens, ["milk", "nuts"]);
    assert.equal(edited.updatedBy, "Júlia");
    const cleared = await products.updateProduct(created.id, { programId: null, onMenu: false }, staffId);
    assert.equal(cleared.programId, null);
    assert.ok(!(await products.menu()).some((p) => p.id === created.id));
    assert.ok((await products.allProducts()).some((p) => p.id === created.id));
  });

  it("refuses an unknown card and an unknown product", async () => {
    const staffId = await createStaff("owner");
    const [first] = await products.menu();
    await expectDomainError(products.updateProduct(first!.id, { programId: "tea" }, staffId), "UNKNOWN_PROGRAM");
    await expectDomainError(
      products.updateProduct("00000000-0000-0000-0000-000000000000", { soldOut: true }, staffId),
      "PRODUCT_NOT_FOUND",
    );
  });
});

describe("stock (BalcaoEstoque, BalcaoEntrega)", () => {
  let stock: typeof import("../src/server/operations/stock");
  before(async () => {
    stock = await import("../src/server/operations/stock");
  });

  it("keeps the level as the sum of movements: a count records only the difference", async () => {
    const staffId = await createStaff("barista", "Ana Costa");
    const [oat] = await stock.stockItems();
    assert.ok(oat);
    assert.equal(oat.name, "Oat milk");
    const first = await stock.recordCount({ counts: [{ itemId: oat.id, counted: 4 }], reason: "waste", staffId });
    assert.equal(first.items.find((i) => i.id === oat.id)?.level, oat.level + (4 - oat.level));
    await stock.recordCount({ counts: [{ itemId: oat.id, counted: 3 }], reason: "waste", staffId });
    const rows = await db.query<{ delta: number; counted: number }>(
      `SELECT delta, counted FROM stock_movements WHERE item_id = $1 AND kind = 'count' ORDER BY created_at`,
      [oat.id],
    );
    assert.deepEqual(
      rows.slice(-2).map((r) => [r.delta, r.counted]),
      [
        [4 - oat.level, 4],
        [-1, 3],
      ],
    );
    assert.equal((await stock.stockItems()).find((i) => i.id === oat.id)?.level, 3);
  });

  it("never counts twice with the same key, and refuses the key for a delivery", async () => {
    const staffId = await createStaff();
    const items = await stock.stockItems();
    const cups = items.find((i) => i.name === "12 oz cups")!;
    const key = `count-${unique()}`;
    const body = {
      counts: [{ itemId: cups.id, counted: 9 }],
      reason: "unrecorded" as const,
      staffId,
      idempotencyKey: key,
    };
    await stock.recordCount(body);
    const again = await stock.recordCount(body);
    assert.equal(again.replayed, true);
    assert.equal(again.items.find((i) => i.id === cups.id)?.level, 9);
    await expectDomainError(
      stock.recordDelivery({ items: [{ itemId: cups.id, quantity: 2 }], staffId, idempotencyKey: key }),
      "IDEMPOTENCY_CONFLICT",
    );
  });

  it("adds a delivery and closes the open order", async () => {
    const managerId = await createStaff("manager", "Júlia Moreira");
    const baristaId = await createStaff();
    const berries = (await stock.stockItems()).find((i) => i.name === "Strawberries")!;
    const ordered = await stock.orderStock({ itemId: berries.id, quantity: 7, staffId: managerId });
    assert.equal(ordered.onOrder, 7);
    const after = await stock.recordDelivery({
      items: [{ itemId: berries.id, quantity: 6 }],
      note: "supplier",
      staffId: baristaId,
      idempotencyKey: `delivery-${unique()}`,
    });
    const item = after.items.find((i) => i.id === berries.id)!;
    assert.equal(item.level, berries.level + 6);
    assert.equal(item.onOrder, 0);
    const log = await db.queryOne<{ detail: string }>(
      `SELECT detail FROM staff_audit WHERE staff_id = $1 AND area = 'stock' ORDER BY created_at DESC LIMIT 1`,
      [baristaId],
    );
    assert.match(log!.detail, /Strawberries \+6\. Strawberries 1 short\. Tell the supplier/);
  });

  it("refuses an unknown item and keeps movements and the team log append-only", async () => {
    const staffId = await createStaff();
    await expectDomainError(
      stock.recordCount({
        counts: [{ itemId: "00000000-0000-0000-0000-000000000000", counted: 1 }],
        reason: "waste",
        staffId,
      }),
      "STOCK_ITEM_NOT_FOUND",
    );
    await assert.rejects(db.query(`UPDATE stock_movements SET delta = 100`), /append-only/);
    await assert.rejects(db.query(`DELETE FROM stock_movements`), /append-only/);
    await assert.rejects(db.query(`DELETE FROM staff_audit`), /append-only/);
    await assert.rejects(db.query(`TRUNCATE staff_audit`), /append-only/);
  });
});

describe("shift tasks (BalcaoTarefas)", () => {
  let tasks: typeof import("../src/server/operations/tasks");
  let shifts: typeof import("../src/server/operations/shifts");
  before(async () => {
    tasks = await import("../src/server/operations/tasks");
    shifts = await import("../src/server/operations/shifts");
  });

  it("ticks and unticks for today, shows only tasks for anyone or for me, and logs it", async () => {
    const managerId = await createStaff("manager", "Júlia Moreira");
    const anaId = await createStaff("barista", "Ana Costa");
    const daviId = await createStaff("barista", "Davi Oliveira");
    const fridge = await tasks.createTask(
      { kind: "task", title: `Check fridge ${unique()}`, repeat: "opening" },
      managerId,
    );
    const forDavi = await tasks.createTask(
      { kind: "task", title: `Davi only ${unique()}`, assigneeId: daviId },
      managerId,
    );
    await tasks.createTask({ kind: "note", title: "Sandwiches are sold out" }, managerId);

    const list = await tasks.tasksForToday(anaId);
    assert.ok(list.some((t) => t.id === fridge.id));
    assert.ok(!list.some((t) => t.id === forDavi.id));
    assert.equal((await tasks.handoverNotes())[0]?.from, "Júlia");

    const done = await tasks.setTaskDone({ taskId: fridge.id, done: true, staffId: anaId });
    assert.equal(done.done, true);
    assert.equal(done.doneBy, "Ana");
    const undone = await tasks.setTaskDone({ taskId: fridge.id, done: false, staffId: anaId });
    assert.equal(undone.done, false);
    await expectDomainError(tasks.setTaskDone({ taskId: forDavi.id, done: true, staffId: anaId }), "TASK_NOT_FOUND");

    // A repeating task starts unticked on the next day; a done one-off task is gone.
    const once = await tasks.createTask({ kind: "task", title: `Swap the sign ${unique()}` }, managerId);
    await tasks.setTaskDone({ taskId: fridge.id, done: true, staffId: anaId });
    await tasks.setTaskDone({ taskId: once.id, done: true, staffId: anaId });
    await db.withTransaction(async (tx) => {
      await tx.query(`SET LOCAL roots.ledger_maintenance = 'on'`);
      await tx.query(`UPDATE task_checks SET day = day - 1 WHERE task_id = ANY($1::uuid[])`, [[fridge.id, once.id]]);
    });
    const tomorrow = await tasks.tasksForToday(anaId);
    assert.equal(tomorrow.find((t) => t.id === fridge.id)?.done, false);
    assert.ok(!tomorrow.some((t) => t.id === once.id));

    const log = await db.query<{ action: string }>(
      `SELECT action FROM staff_audit WHERE staff_id = $1 ORDER BY created_at`,
      [anaId],
    );
    assert.match(log[0]!.action, /^Ticked off “Check fridge/);
    await assert.rejects(db.query(`UPDATE task_checks SET done = true`), /append-only/);
  });

  it("lists who is on today and what I recorded", async () => {
    const managerId = await createStaff("manager", "Júlia Moreira");
    const anaId = await createStaff("barista", "Ana Costa");
    await shifts.addShift({
      staffId: anaId,
      startsAt: new Date(Date.now() - 3_600_000).toISOString(),
      endsAt: new Date(Date.now() + 3_600_000).toISOString(),
      createdBy: managerId,
    });
    const on = await shifts.onShiftToday();
    assert.equal(on.find((s) => s.staffId === anaId)?.who, "Ana C.");

    const customer = await createCustomer({ firstName: "Pedro", lastName: "Lima" });
    await loyalty.recordPurchase({ code: customer.memberCode, items: { coffee: 2 }, staffId: anaId });
    const recorded = await shifts.recordedToday(anaId);
    assert.deepEqual(
      recorded.map((r) => [r.what, r.detail, r.delta]),
      [["Pedro L.", "Coffee", 2]],
    );
  });
});

describe("team log (PainelAtividades)", () => {
  it("records balance fixes and product edits with who did them, never the customer's email", async () => {
    const log = await import("../src/server/operations/team-log");
    const products = await import("../src/server/products");
    const managerId = await createStaff("manager", "Júlia Moreira");
    const customer = await createCustomer({ firstName: "Pedro", lastName: "Lima" });
    await loyalty.recordAdjustment({
      code: customer.memberCode,
      program: "bowl",
      delta: 2,
      note: "Scanner failed, receipt checked",
      staffId: managerId,
    });
    const [latte] = (await products.menu()).filter((p) => p.slug === "latte");
    await products.updateProduct(latte!.id, { soldOut: true }, managerId);
    await products.updateProduct(latte!.id, { soldOut: false }, managerId);

    const entries = (await log.teamLog({ limit: 50 })).filter((e) => e.who === "Júlia M.");
    assert.deepEqual(
      entries.slice(0, 3).map((e) => [e.area, e.action]),
      [
        ["menu", "Marked Latte as back in stock"],
        ["menu", "Marked Latte as sold out"],
        ["stamps", "Fixed Pedro L.: Bowls +2"],
      ],
    );
    assert.equal(entries[2]?.detail, "Scanner failed, receipt checked");
    assert.ok(!JSON.stringify(entries).includes("@example.ie"));
  });
});

describe("loyalty rule versions (PainelFidelidade, PtPublish)", () => {
  it("lets started cards finish with the old rule and moves them to the new one at redemption", async () => {
    const ownerId = await createStaff("owner", "Bruno Silva");
    const baristaId = await createStaff();
    const started = await createCustomer();
    const fresh = await createCustomer();
    await loyalty.recordPurchase({ code: started.memberCode, items: { sandwich: 5 }, staffId: baristaId });

    const rule = await loyalty.publishProgramRule(
      "sandwich",
      {
        name: "Sandwich club",
        reward: "1 small açaí",
        stampsRequired: 8,
        color: "peach",
        avgPriceCents: 1200,
        rewardPriceCents: 690,
      },
      ownerId,
    );
    assert.equal(rule.stampsRequired, 8);
    assert.equal(rule.publishedBy, "Bruno");

    const sandwich = async (code: string) =>
      (await loyalty.buildMember((await loyalty.findOpenMemberByCode(code))!)).programs.find(
        (p) => p.id === "sandwich",
      )!;
    // Started under 6: still 6. A new card: 8.
    assert.equal((await sandwich(started.memberCode)).stampsRequired, 6);
    assert.equal((await sandwich(fresh.memberCode)).stampsRequired, 8);

    // One more stamp fills the old card; redeeming takes 6, and the next card is on the new rule.
    await loyalty.recordPurchase({ code: started.memberCode, items: { sandwich: 2 }, staffId: baristaId });
    assert.equal((await sandwich(started.memberCode)).ready, 1);
    const redeemed = await loyalty.recordRedemption({
      code: started.memberCode,
      program: "sandwich",
      staffId: baristaId,
    });
    assert.equal(redeemed.result.balance, 1);
    assert.equal(redeemed.result.program.stampsRequired, 8);
    assert.equal((await sandwich(started.memberCode)).progress, 1);

    const versions = await db.query(`SELECT 1 FROM program_versions WHERE program_id = 'sandwich'`);
    assert.equal(versions.length, 2);
    await assert.rejects(db.query(`UPDATE program_versions SET stamps_required = 1`), /append-only/);

    // Put the starting rule back for the other tests.
    await loyalty.publishProgramRule(
      "sandwich",
      {
        name: "Sandwiches",
        reward: "1 small açaí",
        stampsRequired: 6,
        color: "peach",
        avgPriceCents: 1200,
        rewardPriceCents: 690,
      },
      ownerId,
    );
  });
});

describe("offers: extra stamps on the server (PainelPromocao, 04-regras-e-api.md)", () => {
  it("doubles stamps while an offer runs, the biggest offer wins, and the daily limit holds", async () => {
    const managerId = await createStaff("manager", "Júlia Moreira");
    const baristaId = await createStaff();
    const created: string[] = [];
    const offer = async (input: Partial<import("../src/server/loyalty").NewPromotion>) => {
      const row = await loyalty.createPromotion(
        {
          title: "Double coffee stamps",
          message: "Every coffee counts twice.",
          active: true,
          kind: "stamps",
          programs: ["coffee"],
          ...input,
        },
        managerId,
      );
      created.push(row.id);
      return row;
    };
    const coffee = (programs: { id: string; balance: number }[]) => balanceOf(programs, "coffee");
    try {
      const double = await offer({ dailyLimit: 2 });
      const customer = await createCustomer();

      // 3 coffees with a limit of 2 a day: 2 doubled, 1 plain.
      const first = await loyalty.recordPurchase({
        code: customer.memberCode,
        items: { coffee: 3, bowl: 1 },
        staffId: baristaId,
      });
      assert.equal(coffee(first.result.programs), 5);
      assert.equal(balanceOf(first.result.programs, "bowl"), 1);
      assert.equal(first.result.awarded, 5);
      const row = await db.queryOne<{ items: number; stamps_delta: number; promotion_id: string; note: string }>(
        `SELECT items, stamps_delta, promotion_id, note FROM loyalty_events
          WHERE member_id = (SELECT id FROM members WHERE member_code = $1) AND program_id = 'coffee'`,
        [customer.memberCode],
      );
      assert.deepEqual([row!.items, row!.stamps_delta, row!.promotion_id], [3, 5, double.id]);
      assert.match(row!.note, /3 × coffee from the counter, Double coffee stamps/);
      const second = await loyalty.recordPurchase({
        code: customer.memberCode,
        items: { coffee: 1 },
        staffId: baristaId,
      });
      assert.equal(coffee(second.result.programs), 6);

      // Two offers at once don't add up: the bigger one counts.
      const triple = await offer({ title: "Triple coffee" });
      await db.query(`UPDATE promotions SET multiplier = 3 WHERE id = $1`, [triple.id]);
      const other = await createCustomer();
      const key = `offer-${unique()}`;
      const sale = await loyalty.recordPurchase({
        code: other.memberCode,
        items: { coffee: 1 },
        staffId: baristaId,
        idempotencyKey: key,
      });
      assert.equal(coffee(sale.result.programs), 3);

      // A retry after the offer ends is still the same sale: it counts once, with the original stamps.
      await loyalty.setPromotionActive(triple.id, false, managerId);
      await loyalty.setPromotionActive(double.id, false, managerId);
      const retry = await loyalty.recordPurchase({
        code: other.memberCode,
        items: { coffee: 1 },
        staffId: baristaId,
        idempotencyKey: key,
      });
      assert.equal(retry.replayed, true);
      assert.equal(coffee(retry.result.programs), 3);
      assert.equal(retry.result.awarded, 3);

      // Not today, or not this card: plain stamps.
      const { today } = (await db.queryOne<{ today: number }>(
        `SELECT extract(isodow FROM now() AT TIME ZONE 'Europe/Dublin')::int AS today`,
      ))!;
      await offer({ days: [(today % 7) + 1] });
      await offer({ programs: ["sandwich"] });
      const plain = await loyalty.recordPurchase({ code: other.memberCode, items: { coffee: 1 }, staffId: baristaId });
      assert.equal(coffee(plain.result.programs), 4);
    } finally {
      for (const id of created) await loyalty.setPromotionActive(id, false);
    }
  });

  it("shows customers only what is running now", async () => {
    const managerId = await createStaff("manager");
    const later = await loyalty.createPromotion(
      {
        title: "Tomorrow only",
        message: "Soon.",
        active: true,
        startsAt: new Date(Date.now() + 86_400_000).toISOString(),
      },
      managerId,
    );
    const now = await loyalty.createPromotion(
      { title: "All week", message: "Now.", active: true, kind: "price" },
      managerId,
    );
    const running = await loyalty.activePromotions();
    assert.ok(running.some((p) => p.id === now.id));
    assert.ok(!running.some((p) => p.id === later.id));
    await loyalty.setPromotionActive(now.id, false);
    await expectDomainError(
      loyalty.createPromotion(
        { title: "Bad", message: "Bad card.", active: true, kind: "stamps", programs: ["tea"] },
        managerId,
      ),
      "UNKNOWN_PROGRAM",
    );
  });
});

describe("recipes and running out (PainelProduto, PainelProdutos)", () => {
  it("saves what one uses and marks the product sold out when a count runs out", async () => {
    const products = await import("../src/server/products");
    const stock = await import("../src/server/operations/stock");
    const managerId = await createStaff("manager", "Júlia Moreira");
    const bananas = (await stock.stockItems()).find((i) => i.name === "Bananas")!;
    const created = await products.createProduct(
      {
        name: `Banana bread ${unique()}`,
        summary: null,
        description: "",
        priceCents: 450,
        programId: null,
        onMenu: true,
        soldOut: false,
        allergens: ["gluten"],
        recipe: [{ itemId: bananas.id, amount: "1" }],
      },
      managerId,
    );
    assert.deepEqual(
      (await products.recipeFor(created.id)).map((r) => [r.name, r.amount]),
      [["Bananas", "1"]],
    );
    assert.equal((await products.recipeSummaries()).get(created.id), "Bananas 1");

    const counted = await stock.recordCount({
      counts: [{ itemId: bananas.id, counted: 0 }],
      reason: "waste",
      staffId: managerId,
    });
    assert.equal(counted.menuChanged, true);
    assert.equal((await products.productBy("id", created.id))?.soldOut, true);

    await expectDomainError(
      products.updateProduct(
        created.id,
        { recipe: [{ itemId: "00000000-0000-0000-0000-000000000000", amount: "1" }] },
        managerId,
      ),
      "STOCK_ITEM_NOT_FOUND",
    );
  });
});

describe("stock panel and activity log (PainelEstoque, PainelAtividades)", () => {
  it("suggests an order back to twice the minimum, then stops once it is on order", async () => {
    const stock = await import("../src/server/operations/stock");
    const staffId = await createStaff("manager", "Júlia Moreira");
    const item = await db.queryOne<{ id: string }>(
      `INSERT INTO stock_items (name, unit, minimum, location_id)
       SELECT $1, 'bags', 5, id FROM locations ORDER BY created_at LIMIT 1 RETURNING id`,
      [`Granola ${unique()}`],
    );
    assert.ok(item);
    await stock.recordDelivery({ items: [{ itemId: item.id, quantity: 9 }], staffId });
    await stock.recordCount({ counts: [{ itemId: item.id, counted: 2 }], reason: "unrecorded", staffId });

    const before = (await stock.stockInsights()).find((i) => i.id === item.id);
    assert.equal(before?.level, 2);
    assert.equal(before?.suggested, 8);
    assert.equal(before?.perDay, 7 / 14);
    assert.equal(before?.daysLeft, 4);

    const after = (await stock.orderSuggested([{ itemId: item.id, quantity: 8 }], staffId)).find(
      (i) => i.id === item.id,
    );
    assert.equal(after?.onOrder, 8);
    assert.equal(after?.suggested, 0);
    assert.equal((await stock.latestMovements(1))[0]?.who, "Júlia");
  });

  it("puts sales in the log by first name and initial, and the area filter leaves them out", async () => {
    const log = await import("../src/server/operations/team-log");
    const staffId = await createStaff("barista", "Ana Costa");
    const customer = await createCustomer({ firstName: "Pedro", lastName: "Lima" });
    await loyalty.recordPurchase({ code: customer.memberCode, items: { coffee: 2, sandwich: 1 }, staffId });

    const entries = await log.activityLog({ area: "stamps", limit: 50 });
    const sale = entries.find((e) => e.action === "Added 2 coffee stamps to Pedro L.");
    assert.equal(sale?.who, "Ana C.");
    // The item, not the card's name: "1 sandwich stamp", never "1 sandwiches stamp".
    assert.ok(entries.some((e) => e.action === "Added 1 sandwich stamp to Pedro L."));
    const stockOnly = await log.activityLog({ area: "stock", limit: 200 });
    assert.ok(stockOnly.every((e) => e.area === "stock"));
    assert.ok(!JSON.stringify(sale).includes("@example.ie"));
  });

  it("lets a manager add a task for someone who is active, and nobody else", async () => {
    const tasks = await import("../src/server/operations/tasks");
    const managerId = await createStaff("manager");
    const baristaId = await createStaff("barista", "Ana Costa");
    const { id } = await tasks.createTask(
      { kind: "task", title: "Descale the machine", detail: "", repeat: "weekly", assigneeId: baristaId },
      managerId,
    );
    assert.ok((await tasks.allTasks()).some((t) => t.id === id && t.repeat === "weekly"));
    await db.query(`UPDATE staff SET active = false WHERE id = $1`, [baristaId]);
    await expectDomainError(
      tasks.createTask(
        { kind: "task", title: "Wipe the tables", detail: "", repeat: "once", assigneeId: baristaId },
        managerId,
      ),
      "STAFF_NOT_FOUND",
    );
  });
});

describe("team: invites and access (PainelEquipe, InviteAccept, INV-14)", () => {
  const tokenFrom = async (email: string) => {
    const row = await db.queryOne<{ url: string }>(
      `SELECT payload->>'url' AS url FROM email_queue WHERE recipient = $1 ORDER BY created_at DESC LIMIT 1`,
      [email],
    );
    assert.ok(row);
    return row.url.split("/").at(-1)!;
  };

  it("sends one working link by email, and only the newest invite works", async () => {
    const team = await import("../src/server/operations/team");
    const managerId = await createStaff("manager", "Júlia Moreira");
    const email = `noor-${unique()}@roots.ie`;
    await team.inviteStaff({ email, role: "barista", invitedBy: managerId, origin: "http://localhost" });
    const old = await tokenFrom(email);
    await team.inviteStaff({ email, role: "manager", invitedBy: managerId, origin: "http://localhost" });
    const token = await tokenFrom(email);
    assert.equal(await team.peekInvite(old), null);
    assert.deepEqual(await team.peekInvite(token), { role: "manager", inviter: "Júlia", location: "Drury Street" });
    const stored = await db.queryOne<{ n: number }>(
      `SELECT count(*)::int AS n FROM staff_invites WHERE token_hash = $1`,
      [token],
    );
    assert.equal(stored?.n, 0, "only the hash of the token is stored");

    const staff = await team.acceptInvite({ token, name: "Noor Ahmed", password: "noor-password" });
    assert.equal(staff.role, "manager");
    await expectDomainError(team.acceptInvite({ token, name: "Noor", password: "noor-password" }), "INVITE_EXPIRED");
    await expectDomainError(
      team.inviteStaff({ email, role: "barista", invitedBy: managerId, origin: "http://localhost" }),
      "ALREADY_ON_TEAM",
    );
  });

  it("signs someone out when their access is turned off, and keeps owners safe", async () => {
    const team = await import("../src/server/operations/team");
    const ownerId = await createStaff("owner");
    const managerId = await createStaff("manager", "Júlia Moreira");
    const baristaId = await createStaff("barista", "Davi Oliveira");
    const manager = { id: managerId, role: "manager" as const };
    const owner = { id: ownerId, role: "owner" as const };

    await team.setStaffAccess({ staffId: baristaId, active: false, actor: manager });
    const off = await db.queryOne<{ active: boolean; signed_out: boolean }>(
      `SELECT active, sessions_valid_after > now() - interval '1 minute' AS signed_out FROM staff WHERE id = $1`,
      [baristaId],
    );
    assert.deepEqual(off, { active: false, signed_out: true });
    await expectDomainError(
      team.setStaffAccess({ staffId: ownerId, active: false, actor: manager }),
      "CANT_CHANGE_OWNER",
    );
    await expectDomainError(
      team.setStaffAccess({ staffId: managerId, active: false, actor: manager }),
      "CANT_CHANGE_SELF",
    );

    // Every other owner off: the last one can't be turned off by anyone.
    await db.query(`UPDATE staff SET active = false WHERE role = 'owner' AND id <> $1`, [ownerId]);
    const secondId = await createStaff("owner");
    await team.setStaffAccess({ staffId: secondId, active: false, actor: owner });
    await db.query(`UPDATE staff SET active = true WHERE id = $1`, [secondId]);
    await team.setStaffAccess({ staffId: ownerId, active: false, actor: { id: secondId, role: "owner" } });
    await expectDomainError(
      team.setStaffAccess({ staffId: secondId, active: false, actor: { id: ownerId, role: "owner" } }),
      "LAST_OWNER",
    );
  });
});

describe("notifications (PainelNotificacoes, PtSend)", () => {
  // 12:00 in Dublin, winter: inside sending hours whatever the real clock says.
  const noon = new Date("2026-12-17T12:00:00Z");
  const received = async (memberCode: string) =>
    (
      await db.query<{ title: string }>(
        `SELECT n.title FROM customer_notifications n JOIN members m ON m.id = n.member_id
          WHERE m.member_code = $1 ORDER BY n.created_at`,
        [memberCode],
      )
    ).map((r) => r.title);

  it("sends only to people who said yes, and never more than 2 a week", async () => {
    const campaigns = await import("../src/server/operations/campaigns");
    const staffId = await createStaff("manager", "Júlia Moreira");
    const yes = await createCustomer({ marketingOptIn: true });
    const no = await createCustomer({ marketingOptIn: false });
    const base = { body: "Every sandwich earns 2 stamps.", audience: "everyone" as const, channels: ["app" as const] };
    for (const title of ["One", "Two", "Three"]) {
      await campaigns.createCampaign({ ...base, title, sendAt: null }, staffId, noon);
    }
    assert.deepEqual(await received(yes.memberCode), ["One", "Two"]);
    assert.deepEqual(await received(no.memberCode), []);
    const log = await db.queryOne<{ action: string }>(
      `SELECT action FROM staff_audit WHERE staff_id = $1 AND area = 'messages' ORDER BY created_at DESC LIMIT 1`,
      [staffId],
    );
    assert.match(log!.action, /^Sent “Three” to \d+ (person|people)$/);
  });

  it("refuses quiet hours and the past, and sends a scheduled one when it is due unless cancelled", async () => {
    const campaigns = await import("../src/server/operations/campaigns");
    const staffId = await createStaff("manager");
    const customer = await createCustomer({ marketingOptIn: true });
    const base = { body: "From Friday.", audience: "everyone" as const, channels: ["wallet" as const] };
    await expectDomainError(
      campaigns.createCampaign({ ...base, title: "Late", sendAt: "2026-12-17T21:30:00Z" }, staffId, noon),
      "QUIET_HOURS",
    );
    await expectDomainError(
      campaigns.createCampaign({ ...base, title: "Past", sendAt: "2026-12-17T10:00:00Z" }, staffId, noon),
      "SEND_TIME_PAST",
    );
    const later = await campaigns.createCampaign(
      { ...base, title: "Christmas bowl", sendAt: "2026-12-17T14:00:00Z" },
      staffId,
      noon,
    );
    const dropped = await campaigns.createCampaign(
      { ...base, title: "Dropped", sendAt: "2026-12-17T14:00:00Z" },
      staffId,
      noon,
    );
    assert.equal(later.status, "scheduled");
    await campaigns.cancelCampaign(dropped.id, staffId);
    await expectDomainError(campaigns.cancelCampaign(dropped.id, staffId), "CAMPAIGN_ALREADY_SENT");
    await db.query(`UPDATE campaigns SET send_at = now() - interval '1 minute' WHERE id = ANY($1::uuid[])`, [
      [later.id, dropped.id],
    ]);
    assert.equal(await campaigns.dispatchDueCampaigns(new Date("2026-12-17T22:00:00Z")), 0, "quiet hours wait");
    assert.ok((await campaigns.dispatchDueCampaigns(noon)) >= 1);
    const titles = await received(customer.memberCode);
    assert.ok(titles.includes("Christmas bowl") && !titles.includes("Dropped"));
    const wallet = await db.queryOne<{ n: number }>(
      `SELECT count(*)::int AS n FROM wallet_sync_queue q JOIN members m ON m.id = q.member_id WHERE m.member_code = $1`,
      [customer.memberCode],
    );
    assert.equal(wallet?.n, 1, "the Wallet card is queued to show the message");
  });

  it("turns café time into an instant across summer time", async () => {
    const campaigns = await import("../src/server/operations/campaigns");
    assert.equal(campaigns.cafeInstant("2026-12-18", "10:30").toISOString(), "2026-12-18T10:30:00.000Z");
    assert.equal(campaigns.cafeInstant("2026-07-01", "10:30").toISOString(), "2026-07-01T09:30:00.000Z");
    assert.equal(campaigns.isQuietHour(new Date("2026-07-01T19:30:00Z")), false);
    assert.equal(campaigns.isQuietHour(new Date("2026-07-01T20:30:00Z")), true);
  });
});

describe("settings (PainelAjustes)", () => {
  it("saves the shop and the limits, logs what changed, and the limits apply to the next message", async () => {
    const settings = await import("../src/server/operations/settings");
    const campaigns = await import("../src/server/operations/campaigns");
    const ownerId = await createStaff("owner");
    const customer = await createCustomer({ marketingOptIn: true });
    const before = await settings.shopSettings();
    try {
      const saved = await settings.updateSettings(
        { ...before, closesAt: "18:00", rewardCostCents: 90, weekly: 0, quietFrom: "13:00", quietUntil: "14:00" },
        ownerId,
      );
      assert.equal(saved.closesAt, "18:00");
      assert.equal(saved.rewardCostCents, 90);
      const log = await db.queryOne<{ detail: string }>(
        `SELECT detail FROM staff_audit WHERE staff_id = $1 AND area = 'settings'`,
        [ownerId],
      );
      assert.equal(log?.detail, "closing time, reward cost, weekly limit, quiet hours");

      // 13:30 Dublin is now quiet; 12:00 isn't, but a weekly limit of 0 means nobody gets it.
      await expectDomainError(
        campaigns.createCampaign(
          { title: "Lunch", body: "Soup's on.", audience: "everyone", channels: ["app"], sendAt: null },
          ownerId,
          new Date("2026-12-17T13:30:00Z"),
        ),
        "QUIET_HOURS",
      );
      const sent = await campaigns.createCampaign(
        { title: "Noon", body: "Soup's on.", audience: "everyone", channels: ["app"], sendAt: null },
        ownerId,
        new Date("2026-12-17T12:00:00Z"),
      );
      assert.equal(sent.reach, 0);
      const got = await db.queryOne<{ n: number }>(
        `SELECT count(*)::int AS n FROM customer_notifications n JOIN members m ON m.id = n.member_id
          WHERE m.member_code = $1`,
        [customer.memberCode],
      );
      assert.equal(got?.n, 0);
    } finally {
      await settings.updateSettings(before, ownerId);
    }
  });
});

describe("customer messages (Avisos)", () => {
  it("shows a customer only the messages sent to their own card", async () => {
    const campaigns = await import("../src/server/operations/campaigns");
    const staffId = await createStaff("manager");
    const mine = await createCustomer({ marketingOptIn: true });
    const theirs = await createCustomer({ marketingOptIn: false });
    await campaigns.createCampaign(
      { title: "Soup’s on", body: "Leek and potato.", audience: "everyone", channels: ["app"], sendAt: null },
      staffId,
      new Date("2026-12-17T12:00:00Z"),
    );
    assert.deepEqual(
      (await campaigns.customerMessages(mine.accountId)).map((m) => m.title).filter((t) => t === "Soup’s on"),
      ["Soup’s on"],
    );
    assert.deepEqual(await campaigns.customerMessages(theirs.accountId), []);
  });
});

describe("shifts (PainelEquipe, Add a shift)", () => {
  it("stores café time and shows it back the same, for active people only", async () => {
    const shifts = await import("../src/server/operations/shifts");
    const team = await import("../src/server/operations/team");
    const campaigns = await import("../src/server/operations/campaigns");
    const managerId = await createStaff("manager");
    const baristaId = await createStaff("barista", "Ciara Brennan");
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Dublin" }).format(new Date());
    await shifts.addShift({
      staffId: baristaId,
      startsAt: campaigns.cafeInstant(today, "13:00").toISOString(),
      endsAt: campaigns.cafeInstant(today, "17:00").toISOString(),
      createdBy: managerId,
    });
    const mine = (await team.shiftsToday()).find((s) => s.staffId === baristaId);
    assert.deepEqual(mine && { who: mine.who, starts: mine.starts, ends: mine.ends }, {
      who: "Ciara B.",
      starts: "13:00",
      ends: "17:00",
    });
    await db.query(`UPDATE staff SET active = false WHERE id = $1`, [baristaId]);
    await expectDomainError(
      shifts.addShift({
        staffId: baristaId,
        startsAt: campaigns.cafeInstant(today, "09:00").toISOString(),
        endsAt: campaigns.cafeInstant(today, "12:00").toISOString(),
        createdBy: managerId,
      }),
      "STAFF_NOT_FOUND",
    );
  });
});

/** Where the test taps are made: next to the shop. Every punch needs a reading (owner's rule). */
const HERE = { latitude: 53.3413, longitude: -6.2622, accuracy: 15 };

/** Puts someone on the rota now (from 2 hours ago), so they may clock in. */
async function onRota(staffId: string, lengthHours = 8) {
  const row = await db.queryOne<{ id: string }>(
    `INSERT INTO shifts (staff_id, location_id, starts_at, ends_at)
     VALUES ($1, (SELECT id FROM locations WHERE active ORDER BY created_at LIMIT 1),
             now() - interval '2 hours', now() - interval '2 hours' + make_interval(hours => $2::int)) RETURNING id`,
    [staffId, lengthHours],
  );
  return row!.id;
}

describe("time clock (docs/clock-in-requirements.md)", () => {
  type Clock = typeof import("../src/server/operations/clock");
  let clock: Clock;
  before(async () => {
    clock = await import("../src/server/operations/clock");
  });

  const hoursFromNow = (hours: number) => new Date(Date.now() + hours * 3600_000).toISOString();
  async function shiftFor(staffId: string, startsInHours: number, lengthHours: number) {
    const row = await db.queryOne<{ id: string }>(
      `INSERT INTO shifts (staff_id, location_id, starts_at, ends_at)
       VALUES ($1, (SELECT id FROM locations WHERE active ORDER BY created_at LIMIT 1), $2, $3) RETURNING id`,
      [staffId, hoursFromNow(startsInHours), hoursFromNow(startsInHours + lengthHours)],
    );
    return row!.id;
  }
  const punchesOf = (staffId: string) =>
    db.query<{ kind: string; source: string; latitude: number | null; distance_m: number | null; geofence: string }>(
      `SELECT kind, source, latitude, distance_m, geofence FROM time_punches WHERE staff_id = $1 ORDER BY at, created_at`,
      [staffId],
    );

  it("follows clock in, break and clock out, and refuses a tap out of order (CLK-RF-01, CLK-RF-02)", async () => {
    const staffId = await createStaff("barista", "Ciara Walsh");
    await onRota(staffId, 4);
    await expectDomainError(clock.punch({ staffId, kind: "break_start", ...HERE }), "NOT_CLOCKED_IN");
    const first = await clock.punch({ staffId, kind: "clock_in", ...HERE });
    assert.equal(first.status.state, "working");
    assert.deepEqual(first.status.next, ["break_start", "clock_out"]);
    await expectDomainError(clock.punch({ staffId, kind: "clock_in", ...HERE }), "ALREADY_CLOCKED_IN");
    await expectDomainError(clock.punch({ staffId, kind: "break_end", ...HERE }), "NOT_ON_BREAK");
    const onBreak = await clock.punch({ staffId, kind: "break_start", ...HERE });
    assert.equal(onBreak.status.state, "break");
    assert.equal(onBreak.status.breakMinutes, 15, "a 4 hour shift: a 15 minute timer");
    await expectDomainError(clock.punch({ staffId, kind: "break_start", ...HERE }), "ALREADY_ON_BREAK");
    // Clocking out on a break ends the break at the same instant.
    const out = await clock.punch({ staffId, kind: "clock_out", ...HERE });
    assert.equal(out.status.state, "off");
    assert.deepEqual(
      (await punchesOf(staffId)).map((p) => p.kind),
      ["clock_in", "break_start", "break_end", "clock_out"],
    );
  });

  it("a repeated key records once, and the same key for another tap is refused (CLK-RF-04)", async () => {
    const staffId = await createStaff("barista", "Dara Quinn");
    await onRota(staffId);
    const key = `clock-${unique()}`;
    await clock.punch({ staffId, kind: "clock_in", idempotencyKey: key, ...HERE });
    await clock.punch({ staffId, kind: "clock_in", idempotencyKey: key, ...HERE });
    assert.equal((await punchesOf(staffId)).length, 1);
    await expectDomainError(
      clock.punch({ staffId, kind: "clock_out", idempotencyKey: key, ...HERE }),
      "IDEMPOTENCY_CONFLICT",
    );
  });

  it("two taps at once clock in once (the row lock, as INV-08)", async () => {
    const staffId = await createStaff("barista", "Eoin Ryan");
    await onRota(staffId);
    const results = await Promise.allSettled([
      clock.punch({ staffId, kind: "clock_in", idempotencyKey: `a-${unique()}`, ...HERE }),
      clock.punch({ staffId, kind: "clock_in", idempotencyKey: `b-${unique()}`, ...HERE }),
    ]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal((await punchesOf(staffId)).length, 1);
  });

  it("checks the distance to the shop, warns the managers and keeps every reading (CLK-LOC)", async () => {
    await db.query(
      `UPDATE locations SET latitude = 53.3412, longitude = -6.2622, geofence_m = 150
        WHERE id = (SELECT id FROM locations WHERE active ORDER BY created_at LIMIT 1)`,
    );
    const staffId = await createStaff("barista", "Fionn Kelly");
    await onRota(staffId);
    const away = await clock.punch({ staffId, kind: "clock_in", latitude: 53.35, longitude: -6.2622, accuracy: 15 });
    assert.equal(away.geofence, "outside");
    assert.ok((away.distanceM ?? 0) > 900);
    const here = await clock.punch({
      staffId,
      kind: "break_start",
      latitude: 53.3413,
      longitude: -6.2622,
      accuracy: 15,
    });
    assert.equal(here.geofence, "inside");
    const rows = await punchesOf(staffId);
    assert.equal(rows[0]?.latitude, 53.35, "clock in keeps the reading");
    assert.equal(rows[1]?.latitude, 53.3413, "a break keeps its reading too");
    assert.equal(rows[1]?.geofence, "inside");
    const log = await db.query<{ action: string }>(
      `SELECT action FROM staff_audit WHERE staff_id = $1 AND area = 'clock'`,
      [staffId],
    );
    assert.match(log[0]?.action ?? "", /^Fionn K\. clocked in \d+ m from the shop$/);
    // Without a reading nothing is recorded (owner's rule: always the location).
    await expectDomainError(clock.punch({ staffId, kind: "clock_out" }), "LOCATION_REQUIRED");
    assert.equal((await punchesOf(staffId)).length, 2);
  });

  it("a long shift starts a 30 minute break and links the punches to the shift", async () => {
    const staffId = await createStaff("barista", "Gráinne Doyle");
    const shiftId = await onRota(staffId, 8);
    const inNow = await clock.punch({ staffId, kind: "clock_in", ...HERE });
    assert.equal(inNow.status.shift?.id, shiftId);
    const onBreak = await clock.punch({ staffId, kind: "break_start", ...HERE });
    assert.equal(onBreak.status.breakMinutes, 30);
    assert.ok(onBreak.status.breakEndsAt);
    assert.equal(Date.parse(onBreak.status.breakEndsAt!) - Date.parse(onBreak.status.breakStartedAt!), 30 * 60_000);
  });

  it("accepts a tap queued offline within 12 hours and ignores an older phone clock (CLK-RF-08)", async () => {
    const staffId = await createStaff("barista", "Hugh Byrne");
    await onRota(staffId);
    const queued = hoursFromNow(-1);
    await clock.punch({ staffId, kind: "clock_in", deviceAt: queued, ...HERE });
    const first = await db.queryOne<{ at: string; source: string }>(
      `SELECT at, source FROM time_punches WHERE staff_id = $1`,
      [staffId],
    );
    assert.equal(first?.source, "offline");
    assert.equal(Date.parse(first!.at), Date.parse(queued));
    await clock.punch({ staffId, kind: "clock_out", deviceAt: hoursFromNow(-20), ...HERE });
    const last = await db.queryOne<{ source: string }>(
      `SELECT source FROM time_punches WHERE staff_id = $1 AND kind = 'clock_out'`,
      [staffId],
    );
    assert.equal(last?.source, "app");
  });

  it("punches only grow; a manager's fix is a new row with a reason (CLK-RF-10)", async () => {
    const staffId = await createStaff("barista", "Iris Nolan");
    const managerId = await createStaff("manager", "Júlia Mendes");
    await onRota(staffId);
    await clock.punch({ staffId, kind: "clock_in", ...HERE });
    await clock.punch({ staffId, kind: "clock_out", ...HERE });
    await assert.rejects(db.query(`UPDATE time_punches SET at = now() WHERE staff_id = $1`, [staffId]), /append-only/);
    await assert.rejects(db.query(`DELETE FROM time_punches WHERE staff_id = $1`, [staffId]), /append-only/);

    const [clockIn] = await db.query<{ id: string }>(
      `SELECT id FROM time_punches WHERE staff_id = $1 AND kind = 'clock_in'`,
      [staffId],
    );
    await clock.fixPunch({
      action: "change",
      punchId: clockIn!.id,
      at: hoursFromNow(-4),
      reason: "Forgot to tap",
      managerId,
    });
    const from = hoursFromNow(-6);
    const to = hoursFromNow(1);
    let [session] = await clock.timesheets({ from, to, staffId });
    assert.ok(session);
    assert.ok(session.workedMinutes >= 239 && session.workedMinutes <= 241);
    assert.equal(session.flags.edited, true);
    await expectDomainError(
      clock.fixPunch({ action: "change", punchId: clockIn!.id, at: hoursFromNow(-3), reason: "Again", managerId }),
      "PUNCH_NOT_FOUND",
    );
    await expectDomainError(
      clock.fixPunch({ action: "add", staffId, kind: "clock_in", at: hoursFromNow(2), reason: "Tomorrow", managerId }),
      "PUNCH_IN_FUTURE",
    );
    const [clockOut] = await db.query<{ id: string }>(
      `SELECT id FROM time_punches WHERE staff_id = $1 AND kind = 'clock_out'`,
      [staffId],
    );
    await clock.fixPunch({ action: "remove", punchId: clockOut!.id, reason: "Tapped by mistake", managerId });
    [session] = await clock.timesheets({ from, to, staffId });
    assert.equal(session?.flags.open, true);
    const log = await db.query<{ action: string; detail: string }>(
      `SELECT action, detail FROM staff_audit WHERE staff_id = $1 AND area = 'clock' ORDER BY created_at`,
      [managerId],
    );
    assert.deepEqual(
      log.map((l) => l.action),
      ["Changed a clock-in for Iris N.", "Removed a clock-out for Iris N."],
    );
  });

  it("closes a session left open and says so (CLK-RF-09)", async () => {
    const staffId = await createStaff("barista", "Kate Byrne");
    await db.query(
      `INSERT INTO time_punches (staff_id, location_id, kind, at, source, geofence, created_by)
       VALUES ($1, (SELECT id FROM locations WHERE active ORDER BY created_at LIMIT 1), 'clock_in', $2, 'app', 'inside', $1)`,
      [staffId, hoursFromNow(-20)],
    );
    assert.equal((await clock.clockStatus(staffId)).state, "working");
    await clock.closeStale(undefined, staffId);
    const status = await clock.clockStatus(staffId);
    assert.equal(status.state, "off");
    const [session] = await clock.timesheets({ from: hoursFromNow(-24), to: hoursFromNow(1), staffId });
    assert.equal(session?.flags.auto, true);
    assert.equal(session?.workedMinutes, 8 * 60);
  });

  it("shows my shifts with who overlaps, by first name and initial (CLK-RF-34)", async () => {
    const me = await createStaff("barista", "Liam Cole");
    const mate = await createStaff("barista", "Maeve Dunne");
    const other = await createStaff("barista", "Niamh Shaw");
    const mine = await shiftFor(me, 24, 8);
    await shiftFor(mate, 28, 6);
    await shiftFor(other, 40, 4);
    const shifts = await clock.myShifts(me, hoursFromNow(0), hoursFromNow(72));
    const shift = shifts.find((s) => s.id === mine);
    assert.deepEqual(
      shift?.crew.map((c) => c.who),
      ["Maeve D."],
    );
    assert.equal(shift?.workedMinutes, null);
    assert.ok(!JSON.stringify(shifts).includes("@roots.ie"));
  });

  it("a calendar link stops working when reset or when the person leaves (CLK-RF-43)", async () => {
    const staffId = await createStaff("barista", "Orla Hayes");
    await shiftFor(staffId, 30, 6);
    const first = await clock.resetCalendarFeed(staffId);
    assert.match(first, /^[\w-]{43}$/);
    const feed = await clock.calendarFeed(first);
    assert.equal(feed?.shifts.length, 1);
    const second = await clock.resetCalendarFeed(staffId);
    assert.equal(await clock.calendarFeed(first), null);
    assert.ok(await clock.calendarFeed(second));
    await db.query(`UPDATE staff SET active = false WHERE id = $1`, [staffId]);
    assert.equal(await clock.calendarFeed(second), null);
    assert.equal(await clock.calendarFeed("not-a-token"), null);
  });

  it("clocks in only on a day with a shift, and says so beforehand (owner's rule)", async () => {
    const staffId = await createStaff("barista", "Saoirse Nolan");
    assert.equal((await clock.clockStatus(staffId)).canClockIn, false);
    await expectDomainError(clock.punch({ staffId, kind: "clock_in", ...HERE }), "NO_SHIFT_TODAY");
    // A shift on another day doesn't count.
    await shiftFor(staffId, 50, 6);
    await expectDomainError(clock.punch({ staffId, kind: "clock_in", ...HERE }), "NO_SHIFT_TODAY");
    const shiftId = await onRota(staffId, 6);
    assert.equal((await clock.clockStatus(staffId)).canClockIn, true);
    const inNow = await clock.punch({ staffId, kind: "clock_in", ...HERE });
    assert.equal(inNow.status.shift?.id, shiftId);
    assert.equal((await punchesOf(staffId)).length, 1);
  });

  it("my log has every punch with where it was made, newest first (CLK-API-04)", async () => {
    const staffId = await createStaff("barista", "Tadhg Ward");
    await onRota(staffId);
    await clock.punch({ staffId, kind: "clock_in", ...HERE });
    await clock.punch({ staffId, kind: "break_start", ...HERE });
    await clock.punch({ staffId, kind: "break_end", ...HERE });
    await clock.punch({ staffId, kind: "clock_out", latitude: 53.36, longitude: -6.2622, accuracy: 15 });
    const log = await clock.myPunches(staffId, "1970-01-01T00:00:00Z", hoursFromNow(1));
    assert.deepEqual(
      log.map((p) => p.kind),
      ["clock_out", "break_end", "break_start", "clock_in"],
    );
    assert.ok(log.every((p) => p.distanceM !== null));
    assert.equal(log[0]?.geofence, "outside");
  });

  it("lists who is in now and who is late (CLK-RF-50)", async () => {
    const working = await createStaff("barista", "Pádraig Lynch");
    const late = await createStaff("barista", "Róisín Moore");
    await onRota(working);
    await clock.punch({ staffId: working, kind: "clock_in", ...HERE });
    await shiftFor(late, -0.5, 3);
    const people = await clock.whoIsIn();
    assert.equal(people.find((p) => p.staffId === working)?.state, "working");
    assert.equal(people.find((p) => p.staffId === late)?.state, "late");
  });
});

describe("Toast POS, read only (docs/clock-in-requirements.md §7)", () => {
  type Clock = typeof import("../src/server/operations/clock");
  type Toast = typeof import("../src/server/toast");
  let clock: Clock;
  let toast: Toast;
  before(async () => {
    clock = await import("../src/server/operations/clock");
    toast = await import("../src/server/toast");
  });

  const withToast = async (work: () => Promise<void>) => {
    process.env.TOAST_CLIENT_ID = "client";
    process.env.TOAST_CLIENT_SECRET = "secret";
    process.env.TOAST_RESTAURANT_GUID = "11111111-1111-1111-1111-111111111111";
    toast.resetToastToken();
    try {
      await work();
    } finally {
      delete process.env.TOAST_CLIENT_ID;
      delete process.env.TOAST_CLIENT_SECRET;
      delete process.env.TOAST_RESTAURANT_GUID;
      toast.resetToastToken();
    }
  };

  it("is inert without the variables", () => {
    assert.equal(toast.toastConfig(), null);
  });

  it("signs in once, sends the restaurant and reads people and POS clock-ins", async () => {
    await withToast(async () => {
      const calls: { url: string; headers: Record<string, string> }[] = [];
      const fake = (async (url: string | URL, init?: RequestInit) => {
        const href = String(url);
        calls.push({ url: href, headers: (init?.headers ?? {}) as Record<string, string> });
        if (href.endsWith("/authentication/v1/authentication/login")) {
          assert.deepEqual(JSON.parse(String(init?.body)), {
            clientId: "client",
            clientSecret: "secret",
            userAccessType: "TOAST_MACHINE_CLIENT",
          });
          return Response.json({ token: { accessToken: "tok", expiresIn: 3600 } });
        }
        if (href.includes("/labor/v1/employees")) {
          return Response.json([
            { guid: "e2", firstName: "Ana", lastName: "Costa", email: "ana@roots.ie" },
            { guid: "e1", firstName: "Old", lastName: "Hand", deleted: true },
          ]);
        }
        return Response.json([
          { guid: "t1", employeeReference: { guid: "e2" }, inDate: "2026-12-22T07:00:00.000+0000", regularHours: 7.5 },
          { guid: "t2", deleted: true, employeeReference: { guid: "e2" }, inDate: "2026-12-22T07:00:00.000+0000" },
        ]);
      }) as typeof fetch;
      const people = await toast.toastEmployees(fake);
      assert.deepEqual(people, [{ guid: "e2", name: "Ana Costa", email: "ana@roots.ie" }]);
      const entries = await toast.toastTimeEntries(
        new Date("2026-12-01T00:00:00Z"),
        new Date("2027-01-15T00:00:00Z"),
        fake,
      );
      assert.equal(entries.length, 2, "45 days are two calls of up to 30 days, one live entry each");
      assert.equal(entries[0]?.minutes, 450);
      assert.equal(calls.filter((c) => c.url.endsWith("/login")).length, 1, "the token is reused");
      const read = calls.find((c) => c.url.includes("/timeEntries"))!;
      assert.equal(read.headers["Toast-Restaurant-External-ID"], "11111111-1111-1111-1111-111111111111");
      assert.equal(read.headers.Authorization, "Bearer tok");
      assert.match(read.url, /startDate=2026-12-01T00%3A00%3A00\.000%2B0000/);
    });
  });

  it("links people one to one and lines up Toast hours with the app's day", async () => {
    const owner = await createStaff("owner", "Sorcha Owner");
    const ana = await createStaff("barista", "Ana Costa");
    const other = await createStaff("barista", "Tomás Burke");
    const guid = "22222222-2222-2222-2222-222222222222";
    await clock.linkToast({ staffId: other, employeeGuid: guid, by: owner });
    await clock.linkToast({ staffId: ana, employeeGuid: guid, by: owner });
    const links = await clock.toastLinks();
    assert.equal(links.find((l) => l.staffId === ana)?.toastEmployeeGuid, guid);
    assert.equal(links.find((l) => l.staffId === other)?.toastEmployeeGuid, null, "the link moved");

    await onRota(ana);
    await clock.punch({ staffId: ana, kind: "clock_in", ...HERE });
    const from = new Date(Date.now() - 3600_000).toISOString();
    const to = new Date(Date.now() + 3600_000).toISOString();
    const merged = await clock.timesheetsWithToast(
      { from, to, staffId: ana },
      {
        configured: true,
        entries: async () => [{ employeeGuid: guid, inDate: new Date().toISOString(), minutes: 95 }],
      },
    );
    assert.equal(merged.toast, "on");
    assert.equal(merged.sessions[0]?.toastMinutes, 95);

    const failing = await clock.timesheetsWithToast(
      { from, to, staffId: ana },
      {
        configured: true,
        entries: async () => {
          throw new Error("down");
        },
      },
    );
    assert.equal(failing.toast, "error", "Toast being down never breaks the hours");
    assert.equal(failing.sessions.length, 1);
  });
});
