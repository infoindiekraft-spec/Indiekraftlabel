import { expect, test, type Page } from "@playwright/test";
import { testAdmin } from "./helpers/supabase-admin";
import { createTestProduct } from "./helpers/test-product";

const admin = testAdmin();
test.beforeEach(async ({ page }) => {
  test.skip(!admin, "Coupons need the local Supabase stack");
  // Each test is its own visitor for rate limiting (the app keys limits on the client IP).
  const ip = `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 250) + 1).join(".")}`;
  await page.setExtraHTTPHeaders({ "x-forwarded-for": ip });
});

type CouponInput = Partial<{
  discount_type: "percent" | "fixed";
  value: number;
  min_cart_paise: number;
  max_discount_paise: number;
  expires_at: string;
  is_active: boolean;
  usage_limit_total: number;
}>;

async function createCoupon(input: CouponInput) {
  const code = `E2E-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
  const { data, error } = await admin!
    .from("coupons")
    .insert({ code, discount_type: "fixed", value: 10000, ...input })
    .select("id")
    .single();
  if (error) throw error;
  return { code, id: data.id };
}

/** Adds one of size M and opens the cart page. */
async function cartWith(page: Page, slug: string) {
  await page.goto(`/products/${slug}`);
  await page.locator("fieldset", { hasText: "Size" }).locator("label", { hasText: /^M$/ }).click();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByRole("button", { name: "Open cart, 1 item" })).toBeVisible();
  await page.goto("/cart");
  return page.getByRole("main");
}

async function apply(page: Page, code: string) {
  const main = page.getByRole("main");
  await main.getByLabel("Coupon code").fill(code);
  await main.getByRole("button", { name: "Apply" }).click();
}

test("a coupon applies, follows the minimum cart value, and can be removed", async ({ page }) => {
  const product = await createTestProduct(admin!, { price: 100000, stock: { M: 5 } });
  const coupon = await createCoupon({ discount_type: "percent", value: 1000, min_cart_paise: 150000 });
  try {
    const main = await cartWith(page, product.slug);
    await apply(page, coupon.code.toLowerCase());
    await expect(main.getByRole("alert")).toHaveText("Add ₹500 more to use this code (minimum ₹1,500).");

    await main.getByRole("button", { name: /^Increase quantity/ }).click();
    await expect(main.locator("[data-cart-subtotal]")).toHaveText("₹2,000");
    await apply(page, coupon.code.toLowerCase());
    await expect(main.getByText(`Code ${coupon.code} applied`)).toBeVisible();
    await expect(main.locator("[data-cart-discount]")).toHaveText("−₹200");
    await expect(main.locator("[data-cart-total]")).toHaveText("₹1,800");

    // The coupon is re-checked on every change: below the minimum it stops applying.
    await main.getByRole("button", { name: /^Decrease quantity/ }).click();
    await expect(main.getByText(`Code ${coupon.code} not applied`)).toBeVisible();
    await expect(main.getByText("Add ₹500 more to use this code (minimum ₹1,500).")).toBeVisible();
    await expect(main.locator("[data-cart-total]")).toHaveText("₹1,000");

    // Saved on the server cart.
    await page.reload();
    await expect(main.getByText(`Code ${coupon.code} not applied`)).toBeVisible();

    await main.getByRole("button", { name: `Remove code ${coupon.code}` }).click();
    await expect(main.getByLabel("Coupon code")).toBeVisible();
    await expect(main.locator("[data-cart-total]")).toHaveText("₹1,000");
  } finally {
    await admin!.from("coupons").delete().eq("id", coupon.id);
    await product.remove();
  }
});

test("unknown, inactive, expired and used-up codes are refused", async ({ page }) => {
  const product = await createTestProduct(admin!, { price: 100000, stock: { M: 5 } });
  const inactive = await createCoupon({ is_active: false });
  const expired = await createCoupon({ expires_at: new Date(Date.now() - 60_000).toISOString() });
  const usedUp = await createCoupon({ usage_limit_total: 1 });
  const { data: order, error } = await admin!
    .from("orders")
    .insert({ email: "e2e-coupon@example.com", phone: "9876543210", shipping_address: {}, subtotal_paise: 1000, total_paise: 1000, tax_inclusive: true, gst_rate_bp: 0 })
    .select("id")
    .single();
  if (error) throw error;
  await admin!.from("coupon_redemptions").insert({ coupon_id: usedUp.id, order_id: order.id, email: "e2e-coupon@example.com", discount_paise: 100 });
  try {
    const main = await cartWith(page, product.slug);
    await apply(page, "E2E-NOSUCHCODE");
    await expect(main.getByRole("alert")).toHaveText("This code isn't valid.");
    await apply(page, inactive.code);
    await expect(main.getByRole("alert")).toHaveText("This code isn't valid.");
    await apply(page, expired.code);
    await expect(main.getByRole("alert")).toHaveText("This code has expired.");
    await apply(page, usedUp.code);
    await expect(main.getByRole("alert")).toHaveText("This code is no longer available.");
    await expect(main.locator("[data-cart-total]")).toHaveText("₹1,000");
  } finally {
    await admin!.from("orders").delete().eq("id", order.id);
    await admin!.from("coupons").delete().in("id", [inactive.id, expired.id, usedUp.id]);
    await product.remove();
  }
});

test("code guessing is rate limited", async ({ page }) => {
  const product = await createTestProduct(admin!, { price: 100000, stock: { M: 5 } });
  try {
    const main = await cartWith(page, product.slug);
    for (let i = 0; i < 10; i++) {
      await apply(page, `E2E-GUESS${i}`);
      await expect(main.getByRole("alert")).toHaveText("This code isn't valid.");
      await main.getByLabel("Coupon code").fill("");
    }
    await apply(page, "E2E-GUESS10");
    await expect(main.getByRole("alert")).toHaveText("Too many code attempts. Please wait a few minutes and try again.");
  } finally {
    await product.remove();
  }
});
