import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { PendingOperation } from "../src/components/pending-operation";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

let n = 0;
const op = () => new PendingOperation(() => `key-${++n}`);

describe("WEB-05 PendingOperation", () => {
  it("reuses the key for the same endpoint and body, in any key order", () => {
    const pending = op();
    const a = pending.keyFor("/api/staff/purchase", { code: "x", items: { coffee: 1, bowl: 2 } });
    const b = pending.keyFor("/api/staff/purchase", { items: { bowl: 2, coffee: 1 }, code: "x" });
    assert.equal(a, b);
    assert.notEqual(pending.keyFor("/api/staff/purchase", { code: "x", items: { coffee: 2 } }), a);
  });

  it("keeps the key after a network failure and a 5xx, drops it after an answer", async () => {
    const pending = op();
    const seen: string[] = [];
    const responses: (() => Promise<Response>)[] = [
      () => Promise.reject(new TypeError("offline")),
      async () => new Response(JSON.stringify({ error: "x" }), { status: 503 }),
      async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
      async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
    ];
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      seen.push((init.headers as Record<string, string>)["Idempotency-Key"]!);
      return responses.shift()!();
    }) as typeof fetch;

    const body = { code: "x", quantity: 1 };
    await assert.rejects(pending.send("/api/staff/purchase", body));
    await assert.rejects(pending.send("/api/staff/purchase", body));
    await pending.send("/api/staff/purchase", body);
    await pending.send("/api/staff/purchase", body);
    assert.equal(seen[0], seen[1]);
    assert.equal(seen[1], seen[2]);
    assert.notEqual(seen[2], seen[3]);
  });

  it("drops the key after a 4xx", async () => {
    const pending = op();
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: "No card" }), { status: 404 })) as typeof fetch;
    const first = pending.keyFor("/e", {});
    await assert.rejects(pending.send("/e", {}));
    assert.notEqual(pending.keyFor("/e", {}), first);
  });
});
