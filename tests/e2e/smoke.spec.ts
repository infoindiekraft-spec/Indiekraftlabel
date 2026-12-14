import { expect, test } from "@playwright/test";

test("home page renders the hero and the sample-data notice", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Indiekraft/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Indiekraft home" })).toBeVisible();
  await expect(page.getByRole("note")).toContainText("not Indiekraft stock");
});
