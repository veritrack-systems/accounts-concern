import { expect, test } from "@playwright/test";

test("homepage FAQs expand and the consultation link reaches the form", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Acknowledge" }).click();
  const faq = page.locator(".faq-list details").filter({ hasText: "How do I arrange a consultation?" });
  await faq.locator("summary").click();
  await expect(faq.locator("p")).toBeVisible();
  await faq.locator("summary").click();
  await expect(faq.locator("p")).not.toBeVisible();
  await page.getByRole("link", { name: "Let’s talk about your business" }).click();
  await expect(page).toHaveURL(/\/book$/);
  await expect(page.getByLabel("Topic", { exact: true })).toBeVisible();
});

test("resources support keyboard dismissal, outside clicks and navigation", async ({ page }) => {
  await page.goto("/");
  const resources = page.getByRole("button", { name: "Resources" });
  await resources.click();
  await expect(page.locator("#desktop-resources").getByRole("link", { name: "Tax calendar" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(resources).toHaveAttribute("aria-expanded", "false");
  await expect(resources).toBeFocused();
  await resources.click();
  await page.getByRole("heading", { level: 1 }).click();
  await expect(resources).toHaveAttribute("aria-expanded", "false");
  await resources.click();
  await page.locator("#desktop-resources").getByRole("link", { name: "Tax calendar" }).click();
  await expect(page).toHaveURL(/\/tax-calendar$/);
});

test("homepage stays usable across the header and content breakpoints", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: "Acknowledge" }).click();
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 360, 390, 768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(1);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    if (width < 1280) await expect(page.getByRole("button", { name: "Open menu" })).toBeVisible();
    else await expect(page.getByRole("navigation", { name: "Primary" })).toBeVisible();
  }
  // Load the portraits and footer mark before capturing sections below the fold.
  await page.evaluate(async () => {
    const images = Array.from(document.images);
    for (const image of images) image.loading = "eager";
    await Promise.all(images.map(image => image.decode()));
  });
  await page.screenshot({ path: testInfo.outputPath("homepage-desktop.png"), fullPage: true });
  await page.screenshot({ path: testInfo.outputPath("homepage-hero.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: testInfo.outputPath("homepage-mobile.png"), fullPage: true });
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Property opportunities" }).click();
  await expect(page).toHaveURL(/\/properties$/);
  await expect(page.getByRole("button", { name: "Open menu" })).toBeVisible();
  expect(errors).toEqual([]);
});
