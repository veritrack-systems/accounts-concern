import { expect, test } from "@playwright/test";
import { firm } from "../config/firm";
import { allPaths } from "./paths";

const paths = allPaths();

for (const path of paths) {
  test(`renders ${path}`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.ok()).toBeTruthy();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: firm.name }).first()).toBeVisible();
    const overflow = await page.evaluate(() => {
      const root = document.documentElement;
      return root.scrollWidth - root.clientWidth;
    });
    expect(overflow).toBeLessThanOrEqual(1);
  });
}

test("mobile menu opens", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "menu button is for the narrow layout");
  await page.goto("/");
  await page.getByRole("button", { name: "Open menu" }).click();
  const menu = page.getByRole("navigation", { name: "Primary" });
  await expect(menu.getByRole("link", { name: "Tax calendar" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Property opportunities" })).toBeVisible();
});

test("unknown routes render the not-found page", async ({ page }) => {
  const response = await page.goto("/not-a-real-page");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("not on this site");
});
