import { chromium } from "@playwright/test";

function origin(value, name) {
  const url = new URL(value ?? "not configured");
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new Error(`${name} must be an HTTP(S) origin.`);
  }
  return url.origin;
}

async function check(label, action) {
  try {
    await action();
    console.log(`PASS ${label}`);
  } catch (error) {
    console.error(`FAIL ${label} — ${error.message}`);
    process.exitCode = 1;
  }
}

async function submit(page, site, email, booking) {
  const formPath = booking ? "/book" : "/contact";
  await page.goto(`${site}${formPath}`, { timeout: 30_000 });
  const acknowledge = page.getByRole("button", { name: "Acknowledge" });
  if (await acknowledge.isVisible()) await acknowledge.click();

  await page.getByLabel("Name", { exact: true }).fill("Deployment Smoke Test");
  await page.getByLabel("Email", { exact: true }).fill(email);
  if (booking) {
    const date = page.getByLabel("Preferred date");
    await date.fill(await date.getAttribute("min"));
    await page.getByLabel("Phone", { exact: true }).fill("0000000000");
    await page.getByLabel("How should we meet?").selectOption("video");
    await page.getByLabel("Topic").selectOption("other");
    await page.getByLabel("Anything we should know?").fill("Deployment smoke test. Please disregard this request.");
  } else {
    await page.getByLabel("How can we help?").fill("Deployment smoke test. Please disregard this enquiry.");
  }
  await page.getByRole("checkbox").check();

  const apiPath = booking ? "/api/bookings" : "/api/contact";
  const buttonLabel = booking ? "Request a time" : "Send message";
  console.log(`In the browser, complete the security check on ${formPath} and click “${buttonLabel}”.`);
  const response = await page.waitForResponse((candidate) =>
    new URL(candidate.url()).pathname === apiPath && candidate.request().method() === "POST",
  { timeout: 180_000 });
  if (response.status() !== 201 || (await response.json()).status !== "accepted") {
    throw new Error(`Expected HTTP 201 with status "accepted"; received HTTP ${response.status()}.`);
  }
}

async function main() {
  const site = origin(process.argv[2] ?? process.env.SMOKE_SITE_URL, "Site URL");
  const api = origin(process.argv[3] ?? process.env.SMOKE_API_URL, "API URL");
  const email = process.env.SMOKE_EMAIL?.trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Set SMOKE_EMAIL to an email address you control.");
  }

  const browser = await chromium.launch({ headless: false });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(15_000);
    await check("Contact submission", () => submit(page, site, email, false));
    await check("Booking submission", () => submit(page, site, email, true));
  } finally {
    await browser.close();
  }

  await check("Database health", async () => {
    const response = await fetch(`${api}/health/`, { signal: AbortSignal.timeout(30_000) });
    if (!response.ok || (await response.json()).database !== "ok") {
      throw new Error(`Expected a healthy database at /health/; received HTTP ${response.status}.`);
    }
  });
}

main().catch((error) => {
  console.error(`FAIL ${error.message}`);
  console.error("Usage: SMOKE_EMAIL=<your-email> node scripts/smoke-phase1.mjs <site-origin> <api-origin>");
  process.exitCode = 1;
});
