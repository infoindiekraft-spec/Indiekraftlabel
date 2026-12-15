import { expect, test } from "@playwright/test";
import { signInAsStaff } from "./helpers/staff";
import { testAdmin } from "./helpers/supabase-admin";
import { asNewVisitor } from "./helpers/visitor";

const admin = testAdmin();
test.beforeEach(async ({ page }) => {
  test.skip(!admin, "Needs the local Supabase stack");
  await asNewVisitor(page);
});

test("the overview shows figures, a period switch, the revenue chart and its table", async ({ page }) => {
  await signInAsStaff(page, admin!, "staff");
  const main = page.locator("#admin-main");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("Overview");
  for (const label of ["Revenue", "Orders", "Average order", "Customers", "To fulfil", "In transit", "Awaiting payment", "Low stock"]) {
    await expect(main.locator("dt", { hasText: new RegExp(`^${label}$`) })).toBeVisible();
  }

  const period = main.getByRole("navigation", { name: "Period" });
  await expect(period.getByRole("link", { name: "30 days" })).toHaveAttribute("aria-current", "page");
  await period.getByRole("link", { name: "7 days" }).click();
  await expect(page).toHaveURL(/\/admin\?range=7$/);
  await expect(period.getByRole("link", { name: "7 days" })).toHaveAttribute("aria-current", "page");

  const chart = main.getByRole("group", { name: /Revenue by day/ });
  await expect(chart.locator("[data-day]")).toHaveCount(7);
  await chart.locator("[data-day]").last().hover();
  await expect(main.getByRole("status")).toContainText(/₹[\d,]+/);
  await chart.focus();
  await page.keyboard.press("Home");
  await expect(main.getByRole("status")).toContainText(/order/);
  await page.keyboard.press("Escape");
  await expect(main.getByRole("status")).toHaveCount(0);

  await main.getByText("Show as a table").click();
  await expect(main.getByRole("table", { name: "Revenue and orders by day" }).locator("tbody tr")).toHaveCount(7);

  // Anything other than the offered periods falls back to 30 days.
  await page.goto("/admin?range=9999");
  await expect(main.getByRole("group", { name: /Revenue by day/ }).locator("[data-day]")).toHaveCount(30);
});
