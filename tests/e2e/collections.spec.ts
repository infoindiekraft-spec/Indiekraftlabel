import { expect, test } from "@playwright/test";
import { SAMPLE_ACTIVE_PRODUCTS } from "./helpers/catalogue-mode";

test.describe("collection page", () => {
  test("filters by category on desktop and keeps the URL shareable", async ({ page, isMobile }) => {
    test.skip(isMobile, "desktop sidebar");
    await page.goto("/collections/all");
    await page.getByRole("form", { name: "Filter products" }).getByText("Trousers").click();
    await expect(page).toHaveURL(/category=trousers/);
    await expect(page.locator("[data-result-count]")).toHaveText("2 products");
    await page.reload();
    await expect(page.locator("[data-result-count]")).toHaveText("2 products");
    await page.getByRole("link", { name: "Remove filter: Trousers" }).click();
    await expect(page.locator("[data-result-count]")).toHaveText(`${SAMPLE_ACTIVE_PRODUCTS} products`);
  });

  test("filters from the mobile sheet", async ({ page, isMobile }) => {
    test.skip(!isMobile, "mobile sheet");
    await page.goto("/collections/all");
    await page.getByRole("button", { name: /^Filters/ }).click();
    await page.getByRole("dialog", { name: "Filters" }).getByText("In stock only").click();
    await page.getByRole("button", { name: "Show results" }).click();
    await expect(page).toHaveURL(/stock=1/);
    await expect(page.locator("[data-result-count]")).toHaveText("7 products");
  });

  test("sorts by price", async ({ page }) => {
    await page.goto("/collections/all?category=trousers");
    await page.getByLabel("Sort").selectOption("price-desc");
    await expect(page).toHaveURL(/sort=price-desc/);
    await expect(page.locator("main article h3").first()).toHaveText("Sample Pleated Trouser");
  });

  test("shows an empty state", async ({ page }) => {
    await page.goto("/collections/all?min=100000");
    await expect(page.getByText("No products match these filters.")).toBeVisible();
  });

  test("quick add requires a size and then adds to the cart", async ({ page }) => {
    await page.goto("/collections/all");
    await page.locator("article").first().hover();
    await page.getByRole("button", { name: /Quick view/ }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Add to cart" }).click();
    await expect(dialog.getByRole("alert")).toHaveText("Select a size.");
    await dialog.locator("label", { hasText: /^M$/ }).click();
    await dialog.getByRole("button", { name: "Add to cart" }).click();
    await expect(page.getByRole("button", { name: "Open cart, 1 item" })).toBeVisible();
    await expect(page.getByRole("dialog", { name: "Cart (1)" })).toBeVisible();
  });

  test("unknown collection shows not-found and is never indexed", async ({ page }) => {
    // With Cache Components the first hit may stream with status 200 (Next docs:
    // loading.md "Status codes"); Next then adds noindex. Later hits return 404.
    const res = await page.goto(`/collections/missing-${Date.now()}`);
    expect([200, 404]).toContain(res?.status());
    await expect(page.getByText("This page could not be found")).toBeVisible();
    await expect(page.locator('meta[name="robots"][content="noindex"]')).toHaveCount(1);
  });
});

test("the product type buttons show one type at a time", async ({ page }) => {
  await page.goto("/collections/all");
  const types = page.getByRole("navigation", { name: "Product type" });
  await expect(types.getByRole("link", { name: "All", exact: true })).toHaveAttribute("aria-current", "true");
  const all = await page.locator("[data-result-count]").innerText();
  const second = types.getByRole("link").nth(1);
  await second.click();
  await expect(page).toHaveURL(/category=/);
  await expect(second).toHaveAttribute("aria-current", "true");
  await expect(page.locator("[data-result-count]")).not.toHaveText(all);
  await types.getByRole("link", { name: "All", exact: true }).click();
  await expect(page.locator("[data-result-count]")).toHaveText(all);
});
