import { expect, test } from "@playwright/test";
import { createConfirmedUser, signInViaUi, testAdmin } from "./helpers/supabase-admin";
import { uniqueEmail } from "./helpers/mailpit";

const admin = testAdmin();
const PASSWORD = "lists test 1234";

test.beforeEach(() => {
  test.skip(!admin, "Local Supabase stack is not configured");
});

test("a guest wishlist moves into the account on sign-in and follows the customer", async ({ page, browser }) => {
  const email = uniqueEmail("wishlist");
  await createConfirmedUser(admin!, email, PASSWORD);

  // Saved as a guest.
  await page.goto("/products/sample-overshirt");
  await page.getByRole("button", { name: "Save Sample Overshirt to wishlist", exact: true }).click();
  await expect(page.getByRole("button", { name: "Remove Sample Overshirt from wishlist", exact: true })).toBeVisible();

  await signInViaUi(page, email, PASSWORD, "/account/wishlist");
  const main = page.locator("main");
  await expect(main.getByRole("heading", { name: "Sample Overshirt" })).toBeVisible();
  // The browser copy is cleared once it is in the account.
  expect(await page.evaluate(() => localStorage.getItem("ik-wishlist-v1"))).toContain('"slugs":[]');

  // Another device sees the same list, and can remove from it.
  const other = await browser.newContext();
  const page2 = await other.newPage();
  await signInViaUi(page2, email, PASSWORD, "/account/wishlist");
  await expect(page2.locator("main").getByRole("heading", { name: "Sample Overshirt" })).toBeVisible();
  await page2.goto("/products/sample-overshirt");
  await page2.getByRole("button", { name: "Remove Sample Overshirt from wishlist", exact: true }).click();
  await expect(page2.getByRole("button", { name: "Save Sample Overshirt to wishlist", exact: true })).toBeVisible();
  await other.close();

  await page.reload();
  await expect(main.getByText("Your wishlist is empty.")).toBeVisible();
});

test("recently viewed follows a signed-in customer to another device", async ({ page, browser }) => {
  const email = uniqueEmail("recent");
  await createConfirmedUser(admin!, email, PASSWORD);
  await signInViaUi(page, email, PASSWORD);
  await page.goto("/products/sample-overshirt", { waitUntil: "networkidle" });
  await page.goto("/products/sample-oxford-shirt", { waitUntil: "networkidle" });

  const other = await browser.newContext();
  const page2 = await other.newPage();
  await signInViaUi(page2, email, PASSWORD);
  await page2.goto("/products/sample-linen-shirt");
  const recent = page2.locator("section[aria-labelledby=recent-heading]");
  await expect(recent.getByRole("heading", { name: "Sample Oxford Shirt" })).toBeVisible();
  await expect(recent.getByRole("heading", { name: "Sample Overshirt" })).toBeVisible();
  await other.close();
});
