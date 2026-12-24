import { expect, test, type Page } from "@playwright/test";
import { uniqueEmail } from "./helpers/mailpit";
import { createConfirmedUser, signInViaUi, testAdmin } from "./helpers/supabase-admin";
import { createTestProduct } from "./helpers/test-product";
import { deleteTestOrders } from "./helpers/test-orders";
import { asNewVisitor } from "./helpers/visitor";

const admin = testAdmin();
const PASSWORD = "checkout test 123";
test.beforeEach(async ({ page }) => {
  test.skip(!admin, "Checkout needs the local Supabase stack");
  await asNewVisitor(page);
});

async function addToCart(page: Page, slug: string, quantity: number) {
  await page.goto(`/products/${slug}`);
  await page.locator("fieldset", { hasText: "Size" }).locator("label", { hasText: /^M$/ }).click();
  for (let i = 1; i < quantity; i++) await page.getByRole("button", { name: "Increase quantity" }).click();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByRole("button", { name: `Open cart, ${quantity} ${quantity === 1 ? "item" : "items"}` })).toBeVisible();
}

async function fillAddress(page: Page) {
  const main = page.getByRole("main");
  await main.getByRole("textbox", { name: "Full name" }).fill("Test Customer");
  await main.getByRole("textbox", { name: "Mobile number" }).fill("98765 43210");
  await main.getByRole("textbox", { name: "House number, building, street" }).fill("12 MG Road");
  await main.getByRole("textbox", { name: "PIN code" }).fill("560001");
  await main.getByRole("textbox", { name: "City" }).fill("Bengaluru");
  await main.getByLabel("State").selectOption("Karnataka");
}

async function orderFor(email: string) {
  const { data, error } = await admin!
    .from("orders")
    .select("id, order_number, status, stock_state, user_id, subtotal_paise, discount_paise, total_paise, coupon_code, shipping_address, order_items (quantity, unit_price_paise, discount_paise)")
    .eq("email", email);
  if (error) throw error;
  return data;
}

async function reserved(variantId: string) {
  const { data } = await admin!.from("inventory").select("reserved").eq("variant_id", variantId).single();
  return data?.reserved;
}

test("guest checkout validates the form, then places an order that reserves stock", async ({ page }) => {
  const product = await createTestProduct(admin!, { price: 100000, stock: { M: 2 } });
  const email = uniqueEmail("e2e-checkout");
  try {
    await addToCart(page, product.slug, 2);
    await page.goto("/cart");
    await page.getByRole("main").getByRole("link", { name: "Checkout" }).click();
    await expect(page).toHaveURL(/\/checkout$/);
    const main = page.getByRole("main");
    await expect(main.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login?next=%2Fcheckout");

    await main.getByRole("button", { name: /^Place order/ }).click();
    await expect(main.getByText("Please check the highlighted fields.")).toBeVisible();
    // Every problem is reported in one pass.
    await expect(main.getByText("Enter a valid email address.")).toBeVisible();
    await expect(main.getByText("Enter the recipient's name.")).toBeVisible();
    await expect(main.getByText("Enter a 6-digit PIN code.")).toBeVisible();
    await expect(main.getByText("Choose a state.")).toBeVisible();

    await main.getByRole("textbox", { name: "Email" }).fill(email);
    await fillAddress(page);
    await main.getByRole("button", { name: "Place order · ₹2,000" }).click();
    await expect(main.getByRole("status")).toContainText(/Order IK-\d{4}-\d{6} is placed\./);
    await expect(page.getByRole("dialog", { name: "Pay ₹2,000" })).toBeVisible();

    const [order] = await orderFor(email);
    expect(order).toMatchObject({ status: "pending_payment", stock_state: "reserved", user_id: null, subtotal_paise: 200000, total_paise: 200000 });
    expect(order.shipping_address).toMatchObject({ name: "Test Customer", city: "Bengaluru", state: "Karnataka", pincode: "560001" });
    expect(order.order_items).toEqual([{ quantity: 2, unit_price_paise: 100000, discount_paise: 0 }]);
    expect(await reserved(product.variants.M)).toBe(2);
  } finally {
    await deleteTestOrders(admin!, email);
    await product.remove();
  }
});

test("signed-in checkout uses a saved address and a coupon", async ({ page }) => {
  const product = await createTestProduct(admin!, { price: 150000, stock: { M: 5 } });
  const email = uniqueEmail("e2e-checkout");
  const userId = await createConfirmedUser(admin!, email, PASSWORD);
  await admin!.from("addresses").insert({
    user_id: userId, name: "Saved Person", phone: "+919876543210", line1: "4 Park Street", city: "Bengaluru",
    state: "Karnataka", pincode: "560016", is_default: true,
  });
  const code = `E2E-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
  const { data: coupon } = await admin!.from("coupons").insert({ code, discount_type: "fixed", value: 20000 }).select("id").single();
  try {
    await signInViaUi(page, email, PASSWORD);
    await addToCart(page, product.slug, 1);
    await page.goto("/checkout");
    const main = page.getByRole("main");
    await expect(main.getByText(`Signed in as ${email}`)).toBeVisible();
    await expect(main.getByRole("radio", { name: /Saved Person/ })).toBeChecked();

    await main.getByLabel("Coupon code").fill(code);
    await main.getByRole("button", { name: "Apply" }).click();
    await expect(main.locator("[data-cart-total]")).toHaveText("₹1,300");
    await main.getByRole("button", { name: "Place order · ₹1,300" }).click();
    await expect(page.getByRole("dialog", { name: "Pay ₹1,300" })).toBeVisible();

    const [order] = await orderFor(email);
    expect(order).toMatchObject({ user_id: userId, subtotal_paise: 150000, discount_paise: 20000, total_paise: 130000, coupon_code: code });
    expect(order.shipping_address).toMatchObject({ name: "Saved Person", city: "Bengaluru" });
    expect(order.order_items[0].discount_paise).toBe(20000);
  } finally {
    await deleteTestOrders(admin!, email);
    if (coupon) await admin!.from("coupons").delete().eq("id", coupon.id);
    await admin!.auth.admin.deleteUser(userId);
    await product.remove();
  }
});

test("an item that sells out during checkout is caught before an order is made", async ({ page }) => {
  const product = await createTestProduct(admin!, { price: 100000, stock: { M: 3 } });
  const email = uniqueEmail("e2e-checkout");
  try {
    await addToCart(page, product.slug, 2);
    await page.goto("/checkout");
    const main = page.getByRole("main");
    await main.getByRole("textbox", { name: "Email" }).fill(email);
    await fillAddress(page);
    await expect(main.getByRole("button", { name: "Place order · ₹2,000" })).toBeEnabled();

    // Someone else buys the stock while this page is open.
    await product.setStock("M", 1);
    await main.getByRole("button", { name: "Place order · ₹2,000" }).click();
    await expect(main.getByText(/Please review your cart\./).first()).toBeVisible();
    await expect(main.getByRole("link", { name: "Review your cart" })).toBeVisible();
    expect(await orderFor(email)).toHaveLength(0);
    expect(await reserved(product.variants.M)).toBe(0);
  } finally {
    await product.remove();
  }
});

test("checkout shows the delivery estimate and refuses a PIN code the courier cannot reach", async ({ page }) => {
  const product = await createTestProduct(admin!, { price: 100000, stock: { M: 2 } });
  const email = uniqueEmail("e2e-checkout-pin");
  try {
    await addToCart(page, product.slug, 1);
    await page.goto("/checkout");
    const main = page.getByRole("main");
    await main.getByRole("textbox", { name: "Email" }).fill(email);
    await fillAddress(page);
    await expect(main.getByText(/Estimated delivery by \w{3}, \d{1,2} \w{3}/)).toBeVisible();
    await expect(main.getByText("TEST/MOCK estimate")).toBeVisible();

    await main.getByRole("textbox", { name: "PIN code" }).fill("999999");
    await expect(main.getByText("Sorry, we can't deliver to 999999 yet. We currently deliver across Bangalore only.")).toBeVisible();
    const place = main.getByRole("button", { name: /^Place order/ });
    await expect(place).toBeDisabled();

    // The server refuses it too, even if the button is forced.
    await place.evaluate((b) => b.removeAttribute("disabled"));
    await place.click();
    await expect(main.getByText("We can't deliver to this PIN code yet.")).toBeVisible();
    expect(await orderFor(email)).toEqual([]);

    await main.getByRole("textbox", { name: "PIN code" }).fill("560001");
    await expect(main.getByText(/Estimated delivery by/)).toBeVisible();
    await expect(place).toBeEnabled();
    await place.click();
    await expect(main.getByRole("status")).toContainText(/Order IK-\d{4}-\d{6} is placed\./);
    expect(await orderFor(email)).toHaveLength(1);
  } finally {
    await deleteTestOrders(admin!, email);
    await product.remove();
  }
});
