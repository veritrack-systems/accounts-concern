import { expect, test } from "@playwright/test";
import { partners, firm } from "../config/firm";
import { services } from "../lib/services";
test("shows the confirmed partners and only the supplied portrait", async ({ page }) => {
  await page.goto("/about");
  for (const partner of partners) {
    await expect(page.getByRole("heading", { name: partner.fullName })).toBeVisible();
    await expect(page.getByRole("link", { name: partner.email }).first()).toHaveAttribute("href", `mailto:${partner.email}`);
  }
  await expect(page.getByRole("img", { name: partners[0].fullName, exact: true })).toBeVisible();
  await expect(page.getByText("KB", { exact: true })).toBeVisible();
});
test("a service request carries its topic to the booking form", async ({ page }) => {
  const service = services.find(service => service.bookingTopic === "internal-audit")!;
  await page.goto(`/services/${service.slug}`);
  await page.getByRole("link", { name: service.cta }).click();
  await expect(page.getByLabel("Topic", { exact: true })).toHaveValue(service.bookingTopic);
});
test("publishes the confirmed main and WhatsApp contacts", async ({ page }) => {
  await page.goto("/contact");
  await expect(page.locator(`main a[href="tel:${firm.phoneE164}"]`).first()).toBeVisible();
  await expect(page.locator('main a[href^="https://wa.me/"]')).toHaveAttribute("href", `https://wa.me/${firm.phoneE164.slice(1)}`);
});
test("retains old service links and supplies an honest property gallery", async ({ page }) => {
  await page.goto("/services/tax-vat");
  await expect(page).toHaveURL(/\/services\/taxation$/);
  await page.goto("/properties");
  await expect(page.getByRole("heading", { name: "Our gallery is being prepared." })).toBeVisible();
});
