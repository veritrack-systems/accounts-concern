import { expect, test } from "@playwright/test";

test("contact form explains what is missing", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  await page.goto("/contact");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.locator("#name-error")).toHaveText("Enter your name.");
  await expect(page.locator("#email-error")).toHaveText("Enter your email address.");
  await page.getByLabel("Name").fill("Test Sender");
  await page.getByLabel("Email").fill("not-an-email");
  await page.getByLabel("How can we help?").fill("This message is long enough to pass the length check.");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.locator("#email-error")).toHaveText("Enter a valid email address.");
  expect(errors).toEqual([]);
});

test("booking form requires a date and a phone number", async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("button", { name: "Request a time" }).click();
  await expect(page.getByText("Enter your phone number.")).toBeVisible();
  await expect(page.getByText("Choose a date.")).toBeVisible();
});

const submissions = [
  { pagePath: "/contact", apiPath: "/api/contact", button: "Send message" },
  { pagePath: "/book", apiPath: "/api/bookings", button: "Request a time" },
];

for (const { pagePath, apiPath, button } of submissions) {
  for (const failure of ["network error", "timeout", "5xx"]) {
    test(`${pagePath} explains a submission ${failure}`, async ({ page }) => {
      await page.route("https://challenges.cloudflare.com/turnstile/v0/api.js", (route) =>
        route.fulfill({
          contentType: "application/javascript",
          body: `window.turnstile = {
            render(_container, options) { options.callback("test-token"); return "mock"; },
            remove() {}
          };`,
        }),
      );
      if (failure === "timeout") {
        await page.addInitScript(() => {
          const timeout = AbortSignal.timeout.bind(AbortSignal);
          AbortSignal.timeout = (milliseconds) => timeout(milliseconds === 12_000 ? 150 : milliseconds);
        });
      }
      await page.route(apiPath, async (route) => {
        if (failure === "network error") {
          await route.abort("failed");
        } else if (failure === "timeout") {
          await new Promise((resolve) => setTimeout(resolve, 750));
          await route.fulfill({ status: 201, json: { status: "accepted" } }).catch(() => {});
        } else {
          await route.fulfill({ status: 502, body: "Unexpected upstream error" });
        }
      });

      await page.goto(pagePath);
      await page.getByLabel("Name").fill("Smoke Test");
      await page.getByLabel("Email").fill("test@checks.invalid");
      if (pagePath === "/book") {
        await page.getByLabel("Phone").fill("0000000000");
        const date = page.getByLabel("Preferred date");
        await date.fill((await date.getAttribute("min"))!);
        await page.getByLabel("How should we meet?").selectOption("video");
        await page.getByLabel("Topic").selectOption("other");
      } else {
        await page.getByLabel("How can we help?").fill("Testing the form failure message.");
      }
      await page.getByRole("checkbox").check();
      await page.getByRole("button", { name: button }).click();
      const alert = page.getByRole("alert").filter({ hasText: "We couldn’t confirm" });
      await expect(alert).toContainText("Please try again in a few minutes.");
      await expect(alert.getByRole("link", { name: "email us" })).toHaveAttribute("href", /^mailto:/);
      await expect(page.getByLabel("Name")).toHaveValue("Smoke Test");
      await expect(page.getByRole("button", { name: button })).toBeEnabled();
    });
  }
}
