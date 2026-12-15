import type { Page } from "@playwright/test";

/** Makes the page its own visitor for rate limiting (the app keys limits on the client IP). */
export async function asNewVisitor(page: Page) {
  const ip = `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 250) + 1).join(".")}`;
  await page.setExtraHTTPHeaders({ "x-forwarded-for": ip });
}
