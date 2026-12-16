import { expect, test } from "@playwright/test";
import { catalogueFromDatabase } from "./helpers/catalogue-mode";

test.describe("product page", () => {
  test("blocks sold-out variants, asks for a size, then adds the chosen quantity", async ({ page }) => {
    await page.goto("/products/sample-overshirt");
    // Olive / XL is sold out in the sample data.
    const sizes = page.locator("fieldset", { hasText: "Size" });
    await expect(sizes.locator("label", { hasText: /^XL/ }).locator("input")).toBeDisabled();
    await page.getByRole("button", { name: "Add to cart" }).click();
    await expect(page.getByRole("alert").first()).toHaveText("Select a size.");
    await sizes.locator("label", { hasText: /^M$/ }).click();
    await page.getByRole("button", { name: "Increase quantity" }).click();
    await page.getByRole("button", { name: "Add to cart" }).click();
    await expect(page.getByRole("button", { name: "Open cart, 2 items" })).toBeVisible();
  });

  test("unpriced products cannot be bought", async ({ page }) => {
    test.skip(catalogueFromDatabase, "The database cannot publish unpriced products; see the draft test below");
    await page.goto("/products/sample-knit-polo");
    await expect(page.getByText("Price coming soon").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Add to cart" })).toBeDisabled();
  });

  test("draft (unpublished) products are not shown", async ({ page }) => {
    test.skip(!catalogueFromDatabase, "Drafts exist only in the database catalogue");
    await page.goto("/products/sample-knit-polo");
    await expect(page.getByRole("heading", { name: "This page could not be found." })).toBeVisible();
    await page.goto("/search?q=polo");
    await expect(page.getByText("No products match these filters.")).toBeVisible();
  });

  test("PIN checker validates, then shows the labelled test estimate and the store's shipping charge", async ({ page }) => {
    // The e2e server runs the TEST/MOCK shipping adapter (no Shiprocket values).
    await page.goto("/products/sample-oxford-shirt");
    const form = page.locator("form", { hasText: "Check delivery" });
    await form.getByPlaceholder("PIN code").fill("01234");
    await form.getByRole("button", { name: "Check" }).click();
    await expect(form.getByRole("status")).toHaveText("Enter a valid 6-digit PIN code.");
    await form.getByPlaceholder("PIN code").fill("560001");
    await form.getByRole("button", { name: "Check" }).click();
    const status = form.getByRole("status");
    await expect(status).toContainText(/Delivers to 560001\. Estimated delivery by \w{3}, \d{1,2} \w{3}\./);
    await expect(status).toContainText("TEST/MOCK");
    await expect(status).toContainText("Test estimate, not from a courier.");
    await expect(status).toContainText(/Free shipping\.|Shipping ₹/);

    await form.getByPlaceholder("PIN code").fill("999999");
    await form.getByRole("button", { name: "Check" }).click();
    await expect(status).toContainText("Sorry, we can't deliver to 999999 yet.");
    await expect(status).not.toContainText("TEST/MOCK");

    // The last PIN code checked is remembered on this device.
    await page.reload();
    await expect(page.locator("form", { hasText: "Check delivery" }).getByPlaceholder("PIN code")).toHaveValue("999999");
  });

  test("size guide shows no invented measurements", async ({ page }) => {
    await page.goto("/products/sample-oxford-shirt");
    await page.getByRole("button", { name: "Size guide" }).click();
    const dialog = page.getByRole("dialog", { name: "Size guide" });
    await expect(dialog.getByText("Measurements not yet provided")).toBeVisible();
    await expect(dialog.locator("td").filter({ hasText: /\d/ })).toHaveCount(0);
  });

  test("records recently viewed products", async ({ page }) => {
    await page.goto("/products/sample-overshirt", { waitUntil: "networkidle" });
    await page.goto("/products/sample-linen-shirt");
    const recent = page.locator("section[aria-labelledby=recent-heading]");
    await expect(recent.getByRole("heading", { name: "Sample Overshirt" })).toBeVisible();
  });

  test("publishes Product structured data", async ({ page }) => {
    await page.goto("/products/sample-oxford-shirt");
    const data = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent()) ?? "{}");
    expect(data["@type"]).toBe("Product");
    expect(data.offers.priceCurrency).toBe("INR");
    expect(data.offers.price).toBe("1890.00");
  });
});
