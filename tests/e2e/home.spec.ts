import { expect, test } from "@playwright/test";
import { uniqueEmail } from "./helpers/mailpit";
import { testAdmin } from "./helpers/supabase-admin";

test("homepage shows every section with catalogue products", async ({ page }) => {
  await page.goto("/");
  for (const name of [
    "Sample Collection One",
    "New arrivals",
    "Best sellers",
    "How Indiekraft was born",
    "Printed cotton for the festive days",
    "Find your piece",
    "Featured",
    "@indiekraftlabel",
    "First to know.",
  ]) {
    await expect(page.getByRole("heading", { name, exact: true })).toBeAttached();
  }
  // Products come from the catalogue source and are marked as samples.
  await expect(page.getByRole("list", { name: "New arrivals" }).getByRole("article").first()).toBeAttached();
  await expect(page.getByText("Sample", { exact: true }).first()).toBeAttached();
});

test("no horizontal overflow", async ({ page }) => {
  await page.goto("/");
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("newsletter validates, then stores the sign-up (or says plainly that it did not)", async ({ page }) => {
  const admin = testAdmin();
  // Every test run comes from the same IP: start from a clean rate-limit window.
  if (admin) await admin.from("rate_limits").delete().like("key", "newsletter:%");
  await page.goto("/");
  const form = page.locator("form").filter({ hasText: "Email address" });
  await form.getByLabel("Email address").fill("not-an-email");
  await form.getByRole("button", { name: "Subscribe" }).click();
  await expect(form.getByRole("status")).toHaveText("Enter a valid email address.");
  const email = uniqueEmail("news");
  await form.getByLabel("Email address").fill(email);
  await form.getByRole("button", { name: "Subscribe" }).click();
  if (!admin) {
    await expect(form.getByRole("status")).toContainText("was not saved");
    return;
  }
  await expect(form.getByRole("status")).toHaveText("Almost done: check your inbox for a link to confirm your sign-up.");
  const { data } = await admin.from("newsletter_subscribers").select("email, source, confirmed_at").eq("email", email);
  expect(data).toEqual([{ email, source: "homepage", confirmed_at: null }]);
});
