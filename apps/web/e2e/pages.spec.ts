import { expect, test } from "@playwright/test";
import { firm } from "../config/firm";
import { listingPhotos, propertyListings } from "../config/properties";
import { allPaths } from "./paths";

const paths = allPaths();

test.beforeEach(async ({ page }) => {
  // Rendering and link checks run independently of the form security provider.
  await page.route("https://challenges.cloudflare.com/**", (route) => route.abort());
});

for (const path of paths) {
  test(`renders ${path}`, async ({ page, request }) => {
    const response = await page.goto(path);
    expect(response?.ok()).toBeTruthy();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: firm.name }).first()).toBeVisible();
    const overflow = await page.evaluate(() => {
      const root = document.documentElement;
      return root.scrollWidth - root.clientWidth;
    });
    expect(overflow).toBeLessThanOrEqual(1);
    const links = await page.locator("a[href]").evaluateAll((anchors) =>
      [...new Set(anchors.map((anchor) => (anchor as HTMLAnchorElement).href))]
        .filter((href) => new URL(href).origin === location.origin),
    );
    for (const href of links) {
      const target = new URL(href);
      if (target.pathname !== path || target.search) {
        const result = await request.get(href);
        expect(result.ok(), href).toBeTruthy();
        await result.dispose();
      }
      if (target.pathname === path && target.hash) {
        expect(await page.evaluate((id) => Boolean(document.getElementById(id)), decodeURIComponent(target.hash.slice(1))), href).toBe(true);
      }
    }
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

test("the property gallery offers keyboard-accessible enquiry links", async ({ page }) => {
  await page.goto("/properties");
  const gallery = page.getByRole("region", { name: "Property listings" });
  const listing = propertyListings[0];
  const enquire = gallery.getByRole("link", { name: listing ? `Enquire about ${listing.title}` : "Enquire about a property" });

  if (listing) {
    await expect(gallery.getByRole("listitem")).toHaveCount(propertyListings.length);
    const photo = gallery.getByRole("img", { name: listing.image.alt }).first();
    await expect(photo).toBeVisible();
    await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  } else {
    await expect(gallery.getByRole("heading", { name: "No properties are listed at the moment" })).toBeVisible();
  }

  await enquire.focus();
  await expect(enquire).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(listing ? `/contact?property=${encodeURIComponent(listing.slug)}` : "/contact");
  if (listing) {
    await expect(page.getByLabel("How can we help?")).toHaveValue(/^I’d like to enquire about /);
    expect(await page.getByLabel("How can we help?").inputValue()).toContain(listing.title);
  }
});

test("an unknown property identifier leaves the enquiry form blank", async ({ page }) => {
  await page.goto("/contact?property=not-a-listed-property");
  await expect(page.getByLabel("How can we help?")).toHaveValue("");
});

test("the property slideshow advances, opens full screen and lists related properties", async ({ page }) => {
  const listing = propertyListings[0];
  test.skip(!listing, "no property listing to preview");
  if (!listing) return;

  const total = String(listingPhotos(listing).length).padStart(2, "0");
  await page.goto(`/properties/${listing.slug}`);
  const gallery = page.getByRole("region", {
    name: `${listing.title}, ${listing.location} photo gallery`,
  });

  await expect(gallery.getByText(`Photo 01 / ${total}`, { exact: true })).toBeVisible();
  await gallery.getByRole("button", { name: "Next photo" }).click();
  await expect(gallery.getByText(`Photo 02 / ${total}`, { exact: true })).toBeVisible();

  await gallery.getByRole("button", { name: "Open photo full screen" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Next photo" }).click();
  await expect(dialog).toBeVisible();

  await page.getByRole("button", { name: "Close full-screen photo" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("heading", { name: "Related properties" })).toBeVisible();
});

test("acknowledging the cookie notice is remembered in local storage", async ({ page, context }) => {
  await page.goto("/cookies");
  await page.getByRole("button", { name: "Acknowledge" }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: "Acknowledge" })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("ac-cookie-notice"))).toBe("acknowledged");
  expect(await context.cookies()).toEqual([]);
});
