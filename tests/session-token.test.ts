import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SignJWT } from "jose";
import { signSessionToken, verifySessionToken } from "../src/server/session-token";

const secret = "a-very-long-session-secret-for-the-tests-0123456789";

describe("SEC-02 session tokens", () => {
  it("round-trips the claims for the right role", async () => {
    const token = await signSessionToken({ sub: "u1", email: "a@b.ie", role: "customer" }, secret);
    const claims = await verifySessionToken(token, "customer", secret);
    assert.equal(claims?.sub, "u1");
    assert.equal(claims?.email, "a@b.ie");
  });

  it("keeps staff and customer sessions apart", async () => {
    const customer = await signSessionToken({ sub: "u1", email: "a@b.ie", role: "customer" }, secret);
    const staff = await signSessionToken({ sub: "s1", email: "s@b.ie", role: "staff" }, secret);
    assert.equal(await verifySessionToken(customer, "staff", secret), null);
    assert.equal(await verifySessionToken(staff, "customer", secret), null);
  });

  it("rejects expired tokens", async () => {
    const issued = new Date("2026-01-01T00:00:00Z");
    const token = await signSessionToken({ sub: "s1", email: "s@b.ie", role: "staff" }, secret, issued);
    const later = new Date(issued.getTime() + 13 * 60 * 60 * 1000);
    assert.equal(await verifySessionToken(token, "staff", secret, later), null);
    const within = new Date(issued.getTime() + 11 * 60 * 60 * 1000);
    assert.ok(await verifySessionToken(token, "staff", secret, within));
  });

  it("rejects forged tokens and tokens without a role", async () => {
    const forged = await signSessionToken(
      { sub: "u1", email: "a@b.ie", role: "staff" },
      "another-secret-of-enough-length-000000",
    );
    assert.equal(await verifySessionToken(forged, "staff", secret), null);
    const roleless = await new SignJWT({ email: "a@b.ie" })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("u1")
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode(secret));
    assert.equal(await verifySessionToken(roleless, "staff", secret), null);
    assert.equal(await verifySessionToken("not.a.jwt", "staff", secret), null);
  });
});
