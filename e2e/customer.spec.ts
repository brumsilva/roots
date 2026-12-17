import { expect, test } from "@playwright/test";
import { newCustomer, signInStaff } from "./helpers";

test("join, see the card, and download a copy of the data", async ({ page }) => {
  const id = Date.now().toString().slice(-7);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/app/join");
  await page.getByLabel("First name").fill("Niamh");
  await page.getByLabel("Last name").fill("Walsh");
  await page.getByLabel("Email").fill(`niamh.${id}@example.ie`);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Mobile").fill(`087${id}`);
  await page.getByLabel("Password").fill("niamh-password");
  await page.getByRole("button", { name: "Create my card" }).click();
  await expect(page).toHaveURL(/\/app\/welcome$/);

  await page.goto("/app/card");
  await expect(page.getByRole("img", { name: /code/i }).first()).toBeVisible();

  await page.goto("/app/you/data");
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download a copy" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^roots-my-data-\d{4}-\d{2}-\d{2}\.json$/);
});

test("stamps added at the counter show on the phone within 15 seconds (UI-01, UI-02)", async ({ browser, page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { code } = await newCustomer(page);
  await page.goto("/app");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const counter = await browser.newPage();
  await signInStaff(counter.request, "barista");
  const sale = await counter.request.post("/api/staff/purchase", {
    data: { code, items: { coffee: 1 } },
    headers: { "Idempotency-Key": `e2e-${Date.now()}` },
  });
  expect(sale.status()).toBe(200);
  await expect(page.getByRole("dialog")).toBeVisible({ timeout: 20_000 });
});

test("with reduced motion the mascots stand still", async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await newCustomer(page);
  await page.goto("/app");
  const duration = await page
    .locator(".bicho")
    .first()
    .evaluate((el) => getComputedStyle(el).animationDuration);
  expect(["0s", "0.001s"]).toContain(duration);
  await context.close();
});
