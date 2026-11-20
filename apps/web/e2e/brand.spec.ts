import { expect, test, type Locator } from "@playwright/test";
import { partners, firm } from "../config/firm";
import { services } from "../lib/services";

function channel(value: number) {
  const scaled = value / 255;
  return scaled <= 0.04045 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
}

function contrast(foreground: string, background: string) {
  const luminance = (color: string) => {
    const [red, green, blue] = color.match(/\d+/g)!.slice(0, 3).map(Number);
    return channel(red!) * 0.2126 + channel(green!) * 0.7152 + channel(blue!) * 0.0722;
  };
  const [dark, light] = [luminance(foreground), luminance(background)].sort((left, right) => left - right);
  return (light! + 0.05) / (dark! + 0.05);
}

async function paint(locator: Locator) {
  return locator.evaluate((element) => {
    const style = getComputedStyle(element);
    let node = element.parentElement;
    let backdrop = getComputedStyle(document.body).backgroundColor;
    while (node) {
      const background = getComputedStyle(node).backgroundColor;
      if (background !== "rgba(0, 0, 0, 0)" && background !== "transparent") {
        backdrop = background;
        break;
      }
      node = node.parentElement;
    }
    return { color: style.color, background: style.backgroundColor, backdrop };
  });
}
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
test("skip link and not-found action are white on burgundy", async ({ page }) => {
  await page.goto("/not-a-real-page");
  const home = await paint(page.getByRole("link", { name: "Back to the home page" }));
  expect(contrast(home.color, home.background)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(home.background, home.backdrop)).toBeGreaterThanOrEqual(3);

  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = await paint(page.getByRole("link", { name: "Skip to content" }));
  expect(contrast(skip.color, skip.background)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(skip.background, skip.backdrop)).toBeGreaterThanOrEqual(3);
});
test("login contact button is ivory on the deep panel", async ({ page }) => {
  await page.goto("/login");
  const contact = await paint(page.locator("aside").getByRole("link", { name: "Contact" }));
  expect(contrast(contact.color, contact.background)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(contact.background, contact.backdrop)).toBeGreaterThanOrEqual(3);
});
test("retains old service links and supplies an honest property gallery", async ({ page }) => {
  await page.goto("/services/tax-vat");
  await expect(page).toHaveURL(/\/services\/taxation$/);
  await page.goto("/properties");
  await expect(page.getByRole("heading", { name: "Our gallery is being prepared." })).toBeVisible();
});
