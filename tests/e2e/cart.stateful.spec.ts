import { expect, test, type Page } from "@playwright/test";
import { uniqueEmail } from "./helpers/mailpit";
import { createConfirmedUser, signInViaUi, testAdmin } from "./helpers/supabase-admin";
import { createTestProduct } from "./helpers/test-product";

const admin = testAdmin();
test.beforeEach(() => test.skip(!admin, "Server cart tests need the local Supabase stack"));

async function addSize(page: Page, slug: string, size: string, expectedCount: number) {
  await page.goto(`/products/${slug}`);
  await page.locator("fieldset", { hasText: "Size" }).locator("label", { hasText: new RegExp(`^${size}$`) }).click();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByRole("button", { name: `Open cart, ${expectedCount} ${expectedCount === 1 ? "item" : "items"}` })).toBeVisible();
}

test("guest cart persists on the server and is priced from the database", async ({ page }) => {
  const product = await createTestProduct(admin!, { price: 150000, stock: { M: 5, L: 5 } });
  try {
    await addSize(page, product.slug, "M", 1);
    await page.goto("/cart");
    const main = page.getByRole("main");
    await expect(main.locator("[data-cart-subtotal]")).toHaveText("₹1,500");

    // Price changes in the database show up in the cart: the client never decides prices.
    await product.setPrice(120000);
    await page.reload();
    await expect(main.locator("[data-cart-subtotal]")).toHaveText("₹1,200");

    // The cart lives on the server: a fresh tab with the same cookies sees it.
    const other = await page.context().newPage();
    await other.goto("/");
    await expect(other.getByRole("button", { name: "Open cart, 1 item" })).toBeVisible();
    await other.close();
  } finally {
    await product.remove();
  }
});

test("stock limits: quantity is capped and shortfalls must be fixed before checkout", async ({ page }) => {
  const product = await createTestProduct(admin!, { price: 100000, stock: { M: 2, L: 3 } });
  try {
    await addSize(page, product.slug, "M", 1);
    await page.goto("/cart");
    const main = page.getByRole("main");
    await main.getByRole("button", { name: "Increase quantity" }).click();
    await expect(main.getByRole("button", { name: "Increase quantity" })).toBeDisabled(); // 2 in stock

    // Someone else buys one: the cart now asks for a change.
    await product.setStock("M", 1);
    await page.reload();
    await expect(main.getByText("Only 1 left: reduce the quantity to continue.")).toBeVisible();
    await expect(main.getByText("Some items need attention before you can check out.")).toBeVisible();
    await main.getByRole("button", { name: "Decrease quantity" }).click();
    await expect(main.getByText("Some items need attention")).toHaveCount(0);

    // Change size in the cart.
    await main.getByRole("combobox", { name: /Size for/ }).selectOption({ label: "L" });
    await expect(main.getByRole("combobox", { name: /Size for/ })).toHaveValue(product.variants.L);

    // Sold out entirely.
    await product.setStock("L", 0);
    await page.reload();
    await expect(main.getByText("Sold out: remove it or choose another size.")).toBeVisible();
    await expect(main.locator("[data-cart-subtotal]")).toHaveText("₹0");
  } finally {
    await product.remove();
  }
});

test("unpublished products drop out of the cart total", async ({ page }) => {
  const product = await createTestProduct(admin!, { price: 100000, stock: { M: 5 } });
  try {
    await addSize(page, product.slug, "M", 1);
    await admin!.from("products").update({ status: "draft" }).eq("id", product.id);
    await page.goto("/cart");
    const main = page.getByRole("main");
    await expect(main.getByText("Item no longer available")).toBeVisible();
    await expect(main.getByText("No longer available: please remove it.")).toBeVisible();
    await main.getByRole("button", { name: /^Remove / }).click();
    await expect(main.getByText("Your cart is empty.")).toBeVisible();
  } finally {
    await product.remove();
  }
});

test("guest cart merges into the account cart on sign-in, and stays with the account", async ({ page }) => {
  const product = await createTestProduct(admin!, { price: 100000, stock: { M: 5, L: 5 } });
  const email = uniqueEmail("cart");
  const password = "cart test 1234";
  await createConfirmedUser(admin!, email, password);
  try {
    // The account already has L in its cart.
    await signInViaUi(page, email, password);
    await addSize(page, product.slug, "L", 1);
    await page.goto("/account");
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("button", { name: "Open cart, 0 items" })).toBeVisible();

    // As a guest, add M twice.
    await addSize(page, product.slug, "M", 1);
    await page.keyboard.press("Escape"); // close the cart drawer
    await page.getByRole("main").getByRole("button", { name: "Increase quantity" }).click();
    await page.getByRole("button", { name: "Add to cart" }).click();
    await expect(page.getByRole("button", { name: "Open cart, 3 items" })).toBeVisible();

    await signInViaUi(page, email, password);
    await expect(page.getByRole("button", { name: "Open cart, 4 items" })).toBeVisible();
    await page.goto("/cart");
    const main = page.getByRole("main");
    await expect(main.getByRole("combobox", { name: /Size for/ })).toHaveCount(2);

    // The guest token is gone: signing out leaves an empty guest cart.
    await page.goto("/account");
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("button", { name: "Open cart, 0 items" })).toBeVisible();
  } finally {
    await product.remove();
  }
});
