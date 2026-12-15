import { expect, test } from "@playwright/test";
import { DEFAULT_SETTINGS, setStoreSettings } from "./helpers/store-settings";
import { testAdmin } from "./helpers/supabase-admin";
import { createTestProduct } from "./helpers/test-product";

const admin = testAdmin();
test.describe.configure({ mode: "serial" });
test.beforeEach(() => test.skip(!admin, "Store settings need the local Supabase stack"));
test.afterAll(async () => {
  if (admin) await setStoreSettings(admin, DEFAULT_SETTINGS);
});

test("cart totals follow the store's GST and shipping settings", async ({ page }) => {
  const product = await createTestProduct(admin!, { price: 100000, stock: { M: 5 } });
  try {
    await page.goto(`/products/${product.slug}`);
    await page.locator("fieldset", { hasText: "Size" }).locator("label", { hasText: /^M$/ }).click();
    await page.getByRole("button", { name: "Add to cart" }).click();
    await expect(page.getByRole("button", { name: "Open cart, 1 item" })).toBeVisible();
    await page.goto("/cart");
    const main = page.getByRole("main");

    // Defaults: prices include GST (5% slab), shipping ₹0.
    await expect(main.locator("[data-cart-total]")).toHaveText("₹1,000");
    await expect(main.locator("[data-cart-shipping]")).toHaveText("₹0");
    await expect(main.locator("[data-cart-tax]")).toHaveText("Includes ₹47.62 GST.");

    // GST added on top, a shipping fee, and free shipping from ₹3,000.
    await setStoreSettings(admin!, { prices_include_gst: false, shipping_fee_paise: 9900, free_shipping_min_paise: 300000 });
    await page.reload();
    await expect(main.locator("[data-cart-shipping]")).toHaveText("₹99");
    await expect(main.locator("[data-cart-tax]")).toHaveText("₹54.95"); // 5% of ₹1,000 + 5% of ₹99
    await expect(main.locator("[data-cart-total]")).toHaveText("₹1,153.95");
    await expect(main.getByText("Add ₹2,000 more for free shipping.")).toBeVisible();

    await main.getByRole("button", { name: "Increase quantity" }).click();
    await expect(main.locator("[data-cart-subtotal]")).toHaveText("₹2,000");
    await main.getByRole("button", { name: "Increase quantity" }).click();
    await expect(main.locator("[data-cart-shipping]")).toHaveText("₹0");
    await expect(main.locator("[data-cart-total]")).toHaveText("₹3,150");
    await expect(main.getByText(/more for free shipping/)).toHaveCount(0);
  } finally {
    await setStoreSettings(admin!, DEFAULT_SETTINGS);
    await product.remove();
  }
});
