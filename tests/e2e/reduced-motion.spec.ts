import { expect, test } from "@playwright/test";

test.use({ reducedMotion: "reduce" });

test("hero headline is fully visible with reduced motion", async ({ page }) => {
  await page.goto("/");
  const word = page.locator("h1 span span span").first();
  await expect
    .poll(() => word.evaluate((el) => getComputedStyle(el).transform), { timeout: 2000 })
    .toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
  await expect
    .poll(() => word.evaluate((el) => Number(getComputedStyle(el).opacity)), { timeout: 2000 })
    .toBe(1);
});
