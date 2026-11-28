import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";

const port = 3100;
const baseURL = `http://127.0.0.1:${port}`;
const channel = process.env.PLAYWRIGHT_CHANNEL ?? (
  process.platform === "darwin" && existsSync("/Applications/Google Chrome.app") ? "chrome" : undefined
);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
    channel,
  },
  webServer: {
    command: `npm run start -- --hostname 127.0.0.1 --port ${port}`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
  },
  projects: [
    {
      name: "desktop",
      testMatch: /.*\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
    },
    {
      name: "mobile",
      testMatch: /(?:a11y|pages)\.spec\.ts/,
      use: { browserName: "chromium", viewport: { width: 360, height: 800 } },
    },
  ],
});
