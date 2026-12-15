import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.PORT ?? 3100);

// Optional: use a preinstalled Chromium (e.g. in sandboxed CI) instead of Playwright's download.
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;

export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "off",
    ...(executablePath ? { launchOptions: { executablePath } } : {}),
  },
  // Tests that change shared database state (stock, prices, test products) run after the
  // rest, so counts and prices seen by read-only tests never change under them. Tests that
  // change store-wide settings (tax, shipping) run last, alone.
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: /\.(stateful|settings)\.spec\.ts$/ },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testIgnore: /\.(stateful|settings)\.spec\.ts$/ },
    {
      name: "stateful-desktop",
      use: { ...devices["Desktop Chrome"] },
      testMatch: /\.stateful\.spec\.ts$/,
      dependencies: ["desktop", "mobile"],
    },
    {
      name: "stateful-mobile",
      use: { ...devices["Pixel 7"] },
      testMatch: /\.stateful\.spec\.ts$/,
      dependencies: ["desktop", "mobile"],
    },
    {
      name: "settings",
      use: { ...devices["Pixel 7"] },
      testMatch: /\.settings\.spec\.ts$/,
      dependencies: ["stateful-desktop", "stateful-mobile"],
    },
  ],
  webServer: {
    command: `npm run start -- -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    // Without Razorpay keys, payments use the labelled TEST/MOCK provider (never in production).
    env: { PAYMENTS_MOCK: "true" },
  },
});
