import "server-only";
import { SignJWT, jwtVerify } from "jose";

// SEC-02. Pure functions so they can be tested without Next.js.

export type SessionRole = "staff" | "customer";

export type SessionClaims = {
  sub: string;
  email: string;
  role: SessionRole;
  /** Issued at, in seconds. Compared with `sessions_valid_after` to end older sessions. */
  iat: number;
};

export const SESSION_TTL_SECONDS: Record<SessionRole, number> = {
  staff: 12 * 60 * 60,
  customer: 30 * 24 * 60 * 60,
};

const encoder = new TextEncoder();

export async function signSessionToken(
  claims: { sub: string; email: string; role: SessionRole },
  secret: string,
  now: Date = new Date(),
): Promise<string> {
  const issuedAt = Math.floor(now.getTime() / 1000);
  return new SignJWT({ email: claims.email, role: claims.role })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(claims.sub)
    .setIssuedAt(issuedAt)
    .setExpirationTime(issuedAt + SESSION_TTL_SECONDS[claims.role])
    .sign(encoder.encode(secret));
}

/**
 * Returns the claims only when the token is valid, unexpired and for `expectedRole`.
 * The `role` claim is what separates staff from customers, not the cookie name.
 */
export async function verifySessionToken(
  token: string,
  expectedRole: SessionRole,
  secret: string,
  now: Date = new Date(),
): Promise<SessionClaims | null> {
  try {
    const { payload } = await jwtVerify(token, encoder.encode(secret), {
      algorithms: ["HS256"],
      currentDate: now,
    });
    if (payload.role !== expectedRole) return null;
    if (typeof payload.sub !== "string" || typeof payload.email !== "string") return null;
    if (typeof payload.iat !== "number") return null;
    return { sub: payload.sub, email: payload.email, role: expectedRole, iat: payload.iat };
  } catch {
    return null;
  }
}
