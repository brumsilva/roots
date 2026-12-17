import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";
import { newCustomer, signInStaff } from "./helpers";

// No serious or critical axe violations on the main screens (WCAG 2.1 AA rules).
async function check(page: Page, path: string) {
  await page.goto(path, { waitUntil: "networkidle" });
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const bad = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

test.describe("accessibility", () => {
  test("join and sign in", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await check(page, "/app/join");
    await check(page, "/app/sign-in");
  });

  test("customer home and card", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await newCustomer(page);
    await check(page, "/app");
    await check(page, "/app/card");
  });

  test("counter", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signInStaff(page.request, "barista");
    await check(page, "/staff/counter");
  });

  test("panel", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await signInStaff(page.request, "owner");
    for (const path of ["/staff", "/staff/customers", "/staff/messages", "/staff/team", "/staff/settings"]) {
      await check(page, path);
    }
  });
});
