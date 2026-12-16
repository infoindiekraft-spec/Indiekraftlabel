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
  // change store-wide settings (tax, shipping, content, team) run last, alone, one width at a time.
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
    {
      // Same store-wide tests at desktop width, after the phone run so the two never overlap.
      name: "settings-desktop",
      use: { ...devices["Desktop Chrome"] },
      testMatch: /\.settings\.spec\.ts$/,
      dependencies: ["settings"],
    },
  ],
  webServer: {
    command: `npm run start -- -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    // Without Razorpay keys, payments use the labelled TEST/MOCK provider (never in production),
    // shipping uses the labelled TEST/MOCK adapter (no Shiprocket values), emails go to the
    // local test inbox (Mailpit) with [TEST/MOCK] subjects (no Resend key),
    // and the assistants use the labelled mock model (build with AI_PROVIDER=mock too, so the
    // stylist button is in the prerendered pages).
    // The webhook and cron secrets below are test-only values for the local server.
    env: {
      PAYMENTS_MOCK: "true",
      AI_PROVIDER: "mock",
      SHIPPING_PROVIDER: "mock",
      EMAIL_PROVIDER: "mock",
      RAZORPAY_WEBHOOK_SECRET: "e2e-webhook-secret-not-real",
      CRON_SECRET: "e2e-cron-secret-not-real-0123456789",
      SHIPROCKET_WEBHOOK_TOKEN: "e2e-courier-token-not-real",
    },
  },
});
