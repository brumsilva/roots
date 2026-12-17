import { expect, test } from "@playwright/test";
import { coffeeBalance, newCustomer, signInStaff } from "./helpers";

// Phase 7's "done when", run against a production build.

test("a barista is sent from the panel to the counter", async ({ page }) => {
  await signInStaff(page.request, "barista");
  await page.goto("/staff");
  await expect(page).toHaveURL(/\/staff\/counter$/);
});

test("a barista can't fix a balance: the API answers 403", async ({ browser, page }) => {
  const customer = await browser.newPage();
  const { code } = await newCustomer(customer);
  await signInStaff(page.request, "barista");
  const response = await page.request.post("/api/staff/adjust", {
    data: { code, program: "coffee", delta: 2, note: "Scanner failed, receipt checked" },
  });
  expect(response.status()).toBe(403);
  expect((await response.json()).error).toBe("Only a manager can do this.");
});

test("a manager sees the panel, the owner sees Settings, the manager doesn't", async ({ browser, page }) => {
  await signInStaff(page.request, "manager");
  await page.goto("/staff");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Settings" })).toHaveCount(0);
  const owner = await browser.newPage();
  await signInStaff(owner.request, "owner");
  await owner.goto("/staff/settings");
  await expect(owner.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
});

test("a second tap after a dropped connection counts the stamps once (WEB-05)", async ({ browser, page }) => {
  const customer = await browser.newPage();
  const { code } = await newCustomer(customer);
  await signInStaff(page.request, "barista");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/staff/counter");
  await page.getByLabel("Or type the code").fill(code);
  await page.getByRole("button", { name: "Find", exact: true }).click();
  const addCoffee = page.getByRole("button", { name: /^Add one coffee/i }).first();
  await addCoffee.click();
  await addCoffee.click();

  // The first purchase reaches the server but the answer never comes back.
  let dropped = false;
  await page.route("**/api/staff/purchase", async (route) => {
    if (dropped) return route.continue();
    dropped = true;
    await route.fetch();
    await route.abort("connectionreset");
  });
  const confirm = page.getByRole("button", { name: /^Add \d+ stamps?/ });
  const total = Number((await confirm.textContent())!.match(/\d+/)![0]);
  await confirm.click();
  await expect(page.getByRole("alert")).toBeVisible();
  await confirm.click();
  await expect(page.locator("h1[aria-live]")).toBeVisible();
  expect(dropped).toBe(true);
  expect(await coffeeBalance(customer.request)).toBe(total);
});
