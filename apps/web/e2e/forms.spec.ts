import { expect, test } from "@playwright/test";

test("contact form explains what is missing", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  await page.goto("/contact");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText("Enter your name.")).toBeVisible();
  await expect(page.getByText("Enter your email address.")).toBeVisible();
  await page.getByLabel("Name").fill("Test Sender");
  await page.getByLabel("Email").fill("not-an-email");
  await page.getByLabel("How can we help?").fill("This message is long enough to pass the length check.");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText("Enter a valid email address.")).toBeVisible();
  expect(errors).toEqual([]);
});

test("booking form requires a date and a phone number", async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("button", { name: "Request a time" }).click();
  await expect(page.getByText("Enter your phone number.")).toBeVisible();
  await expect(page.getByText("Choose a date.")).toBeVisible();
});
