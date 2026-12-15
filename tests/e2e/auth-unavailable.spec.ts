import { expect, test } from "@playwright/test";
import { testAdmin } from "./helpers/supabase-admin";

test("without Supabase, auth pages explain that accounts are not available", async ({ page }) => {
  test.skip(testAdmin() !== null, "Supabase is configured");
  for (const route of ["/login", "/signup", "/forgot-password"]) {
    await page.goto(route);
    await expect(page.getByRole("note").filter({ hasText: "Accounts are not available yet" })).toBeVisible();
  }
  // Account pages cannot be reached without accounts.
  await page.goto("/account");
  await expect(page).toHaveURL(/\/login\?next=%2Faccount$/);
});
