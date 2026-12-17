import "server-only";
import type { Route } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { MANAGERS, type StaffRole } from "@/lib/types";
import { queryOne } from "./db";
import { env, sessionSecret } from "./env";
import { HttpError } from "./http-error";
import type { StaffUser } from "./loyalty/staff";
import { SESSION_TTL_SECONDS, type SessionRole, signSessionToken, verifySessionToken } from "./session-token";

// SEC-02. The `role` claim separates staff from customers; the cookie name is only storage.
export const SESSION_COOKIES: Record<SessionRole, string> = {
  staff: "reading-room-staff",
  customer: "roots-customer",
};

const otherRole = (role: SessionRole): SessionRole => (role === "staff" ? "customer" : "staff");

export const SIGNED_OUT = "Signed out. Sign in again.";
export const MANAGERS_ONLY = "Only a manager can do this.";
export const OWNERS_ONLY = "Only an owner can do this.";

/** Starting a session clears the other role's cookie. */
export async function startSession(role: SessionRole, user: { id: string; email: string }) {
  const store = await cookies();
  const token = await signSessionToken({ sub: user.id, email: user.email, role }, sessionSecret());
  store.set(SESSION_COOKIES[role], token, {
    httpOnly: true,
    sameSite: "strict",
    path: "/",
    secure: env().NODE_ENV === "production",
    maxAge: SESSION_TTL_SECONDS[role],
  });
  store.delete({ name: SESSION_COOKIES[otherRole(role)], path: "/" });
}

export async function endSession(role: SessionRole) {
  (await cookies()).delete({ name: SESSION_COOKIES[role], path: "/" });
}

async function claimsFor(role: SessionRole) {
  const token = (await cookies()).get(SESSION_COOKIES[role])?.value;
  if (!token) return null;
  // Checking expiry reads the clock, which Cache Components only allows at request time.
  await connection();
  return verifySessionToken(token, role, sessionSecret());
}

/**
 * INV-14: the staff row is read on every request, so turning someone off or changing their
 * role applies at once. A session older than `sessions_valid_after` is ignored.
 */
export async function currentStaff(): Promise<StaffUser | null> {
  const claims = await claimsFor("staff");
  if (!claims) return null;
  const row = await queryOne<StaffUser>(
    `SELECT id, email, role, name FROM staff
      WHERE id = $1 AND active
        AND date_trunc('second', sessions_valid_after) <= to_timestamp($2)`,
    [claims.sub, claims.iat],
  );
  return row ?? null;
}

export type CustomerSession = { accountId: string; email: string };

export async function currentCustomer(): Promise<CustomerSession | null> {
  const claims = await claimsFor("customer");
  if (!claims) return null;
  const row = await queryOne<{ id: string; email: string }>(
    `SELECT id, email FROM customer_accounts
      WHERE id = $1 AND date_trunc('second', sessions_valid_after) <= to_timestamp($2)`,
    [claims.sub, claims.iat],
  );
  return row ? { accountId: row.id, email: row.email } : null;
}

/** SEC-04. Every staff route names its roles explicitly (AG-03). */
export async function requireStaff(roles?: readonly StaffRole[]): Promise<StaffUser> {
  const staff = await currentStaff();
  if (!staff) throw new HttpError(401, SIGNED_OUT);
  if (roles && !roles.includes(staff.role)) {
    throw new HttpError(403, roles.includes("manager") ? MANAGERS_ONLY : OWNERS_ONLY);
  }
  return staff;
}

export async function requireCustomer(): Promise<CustomerSession> {
  const customer = await currentCustomer();
  if (!customer) throw new HttpError(401, SIGNED_OUT);
  return customer;
}

// Page guards. They read cookies, so callers render them inside <Suspense> (Cache Components).

export async function requireStaffPage(): Promise<StaffUser> {
  const staff = await currentStaff();
  if (!staff) redirect("/staff/login" as Route);
  return staff;
}

/** Baristas are sent to the counter. */
export async function requireManagerPage(): Promise<StaffUser> {
  const staff = await requireStaffPage();
  if (!(MANAGERS as readonly StaffRole[]).includes(staff.role)) redirect("/staff/counter" as Route);
  return staff;
}

export async function requireOwnerPage(): Promise<StaffUser> {
  const staff = await requireStaffPage();
  if (staff.role !== "owner") redirect("/staff" as Route);
  return staff;
}

export async function requireCustomerPage(returnTo: string): Promise<CustomerSession> {
  const customer = await currentCustomer();
  if (!customer) {
    // The installed app opens on its own welcome screen; the website uses /join.
    if (returnTo === "/app" || returnTo.startsWith("/app/")) redirect("/app/start" as Route);
    redirect(`/join?mode=signin&next=${encodeURIComponent(returnTo)}` as Route);
  }
  return customer;
}
