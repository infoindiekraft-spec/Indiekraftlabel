import { expect, test } from "@playwright/test";
import { catalogueFromDatabase } from "./helpers/catalogue-mode";

const ROUTES = [
  "/",
  "/collections",
  "/collections/all",
  "/products/sample-overshirt",
  "/search?q=shirt",
  "/cart",
  "/about",
  "/contact",
  "/faq",
  "/shipping-policy",
  "/return-policy",
  "/privacy-policy",
  "/terms",
];

test("no page scrolls sideways", async ({ page }) => {
  for (const route of ROUTES) {
    await page.goto(route);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow, `horizontal overflow on ${route}`).toBeLessThanOrEqual(0);
  }
});

test("policy pages the owner has not finished are clearly marked as drafts", async ({ page }) => {
  for (const route of ["/shipping-policy", "/return-policy"]) {
    await page.goto(route);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("note").filter({ hasText: "Draft" })).toHaveCount(0);
  }
  for (const route of ["/privacy-policy", "/terms"]) {
    await page.goto(route);
    await expect(page.getByRole("note").filter({ hasText: "Draft — owner/legal review required" })).toBeVisible();
  }
});

test("search finds products and handles no results", async ({ page }) => {
  await page.goto("/search");
  await page.getByRole("searchbox", { name: "Search products" }).fill("linen");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL(/q=linen/);
  await expect(page.getByText("1 result for “linen”")).toBeVisible();
  await page.goto("/search?q=zzzz");
  await expect(page.getByText("No products match these filters.")).toBeVisible();
});

test("cart page lists items, updates quantity and empties", async ({ page }) => {
  await page.goto("/products/sample-oxford-shirt");
  await page.locator("fieldset", { hasText: "Size" }).locator("label", { hasText: /^L$/ }).click();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByRole("button", { name: "Open cart, 1 item" })).toBeVisible();
  await page.goto("/cart");
  const main = page.getByRole("main");
  await expect(main.getByText("Sample Oxford Shirt")).toBeVisible();
  await main.getByRole("button", { name: "Increase quantity" }).click();
  await expect(main.getByText("₹3,780").first()).toBeVisible();
  await expect(main.getByRole("link", { name: "Checkout" })).toHaveAttribute("href", "/checkout");
  await main.getByRole("button", { name: /^Remove / }).click();
  await expect(main.getByText("Your cart is empty.")).toBeVisible();
});

test("unknown URLs show the branded not-found page", async ({ page }) => {
  await page.goto("/definitely-not-a-page");
  await expect(page.getByRole("heading", { name: "This page could not be found." })).toBeVisible();
  await expect(page.getByRole("link", { name: "Indiekraft home" })).toBeVisible();
});

test("checkout explains that the sample preview cannot take orders", async ({ page }) => {
  test.skip(catalogueFromDatabase, "Only without a database");
  await page.goto("/checkout");
  await expect(page.getByRole("main").getByText(/Checkout needs the store database/)).toBeVisible();
});
