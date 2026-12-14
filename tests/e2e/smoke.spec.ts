import { expect, test } from "@playwright/test";

test("home page renders the wordmark", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "INDIEKRAFT" })).toBeVisible();
  await expect(page).toHaveTitle(/Indiekraft/);
});
