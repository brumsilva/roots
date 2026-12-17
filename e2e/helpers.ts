import { type APIRequestContext, type Page, expect } from "@playwright/test";

export const STAFF_PASSWORD = "e2e-counter-password";
export const STAFF = {
  owner: "owner@e2e.roots.test",
  manager: "manager@e2e.roots.test",
  barista: "barista@e2e.roots.test",
} as const;

let n = 0;
const unique = () => `${Date.now().toString().slice(-6)}${n++}`;

export async function signInStaff(request: APIRequestContext, role: keyof typeof STAFF) {
  const response = await request.post("/api/auth/login", { data: { email: STAFF[role], password: STAFF_PASSWORD } });
  expect(response.status()).toBe(200);
}

/** Registers through the API in the page's context, so the page is signed in as the customer. */
export async function newCustomer(page: Page, overrides: Record<string, unknown> = {}) {
  const id = unique();
  const email = `maeve.${id}@example.ie`;
  const response = await page.request.post("/api/customer/auth/register", {
    data: {
      firstName: "Maeve",
      lastName: "Kelly",
      email,
      phone: `+35387${id.padStart(7, "0").slice(-7)}`,
      password: "maeve-password",
      locationOptIn: false,
      marketingOptIn: false,
      ...overrides,
    },
  });
  expect(response.status()).toBe(201);
  const me = await (await page.request.get("/api/customer/me")).json();
  return { email, code: me.member.member_code as string };
}

export const coffeeBalance = async (request: APIRequestContext) => {
  const me = await (await request.get("/api/customer/me")).json();
  return me.member.programs.find((p: { id: string }) => p.id === "coffee").balance as number;
};
