import { expect, test, type Page } from "@playwright/test";
import { uniqueEmail } from "./helpers/mailpit";
import { testAdmin } from "./helpers/supabase-admin";
import { createTestProduct } from "./helpers/test-product";
import { deleteTestOrders } from "./helpers/test-orders";
import { asNewVisitor } from "./helpers/visitor";

/*
 * Payment flow with the TEST/MOCK provider (the e2e server runs with PAYMENTS_MOCK=true and
 * no Razorpay keys). The mock follows Razorpay's contract, so signature verification,
 * confirmation, stock commitment and failure handling are the production code paths.
 */
const admin = testAdmin();
test.beforeEach(async ({ page }) => {
  test.skip(!admin, "Payments need the local Supabase stack");
  await asNewVisitor(page);
});

async function placeOrder(page: Page, slug: string, email: string, quantity = 1) {
  await page.goto(`/products/${slug}`);
  await page.locator("fieldset", { hasText: "Size" }).locator("label", { hasText: /^M$/ }).click();
  for (let i = 1; i < quantity; i++) await page.getByRole("button", { name: "Increase quantity" }).click();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByRole("button", { name: new RegExp(`^Open cart, ${quantity} item`) })).toBeVisible();
  await page.goto("/checkout");
  const main = page.getByRole("main");
  await main.getByRole("textbox", { name: "Email" }).fill(email);
  await main.getByRole("textbox", { name: "Full name" }).fill("Pay Tester");
  await main.getByRole("textbox", { name: "Mobile number" }).fill("9876543210");
  await main.getByRole("textbox", { name: "House number, building, street" }).fill("1 Test Lane");
  await main.getByRole("textbox", { name: "PIN code" }).fill("560001");
  await main.getByRole("textbox", { name: "City" }).fill("Bengaluru");
  await main.getByLabel("State").selectOption("Karnataka");
  await main.getByRole("button", { name: /^Place order/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("TEST/MOCK payment · no money moves")).toBeVisible();
  return dialog;
}

async function order(email: string) {
  const { data, error } = await admin!
    .from("orders")
    .select("order_number, status, payment_status, stock_state, payments (status, provider, provider_payment_id, error_code)")
    .eq("email", email)
    .single();
  if (error) throw error;
  return data;
}

async function stock(variantId: string) {
  const { data } = await admin!.from("inventory").select("on_hand, reserved").eq("variant_id", variantId).single();
  return data;
}

test("a successful payment confirms the order, takes the stock and empties the cart", async ({ page }) => {
  const product = await createTestProduct(admin!, { price: 100000, stock: { M: 3 } });
  const email = uniqueEmail("e2e-checkout");
  try {
    const dialog = await placeOrder(page, product.slug, email, 2);
    await dialog.getByRole("button", { name: "Pay (test)" }).click();
    await expect(page).toHaveURL(/\/order-success\?order=IK-\d{4}-\d{6}$/);
    const main = page.getByRole("main");
    await expect(main.getByRole("status")).toContainText(/Order IK-\d{4}-\d{6} is confirmed and paid\./);
    await expect(main.locator("[data-order-total]")).toHaveText("₹2,000");
    await expect(page.getByRole("button", { name: /^Open cart, 0 items/ })).toBeVisible();

    const o = await order(email);
    expect(o).toMatchObject({ status: "confirmed", payment_status: "captured", stock_state: "committed" });
    expect(o.payments).toEqual([expect.objectContaining({ status: "captured", provider: "mock" })]);
    expect(await stock(product.variants.M)).toEqual({ on_hand: 1, reserved: 0 });

    // Another browser cannot see this guest order.
    const other = await page.context().browser()!.newContext();
    const stranger = await other.newPage();
    await stranger.goto(`/order-success?order=${o.order_number}`);
    await expect(stranger.getByText("We couldn't find that order in this browser.")).toBeVisible();
    await other.close();
  } finally {
    await deleteTestOrders(admin!, email);
    await product.remove();
  }
});

test("a declined payment can be retried from the failed page", async ({ page }) => {
  const product = await createTestProduct(admin!, { price: 120000, stock: { M: 2 } });
  const email = uniqueEmail("e2e-checkout");
  try {
    const dialog = await placeOrder(page, product.slug, email);
    await dialog.getByRole("button", { name: "Decline (test)" }).click();
    await expect(page).toHaveURL(/\/order-failed\?order=/);
    const main = page.getByRole("main");
    await expect(main.getByRole("status")).toContainText("was not completed");
    await expect(main.getByText(/Your items are held until/)).toBeVisible();
    expect(await order(email)).toMatchObject({ status: "payment_failed", stock_state: "reserved" });
    expect(await stock(product.variants.M)).toEqual({ on_hand: 2, reserved: 1 });

    await main.getByRole("button", { name: "Try again · ₹1,200" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Pay (test)" }).click();
    await expect(page).toHaveURL(/\/order-success\?order=/);
    const o = await order(email);
    expect(o).toMatchObject({ status: "confirmed", payment_status: "captured" });
    expect(o.payments).toHaveLength(1); // the same provider order is reused for the retry
    expect(await stock(product.variants.M)).toEqual({ on_hand: 1, reserved: 0 });
  } finally {
    await deleteTestOrders(admin!, email);
    await product.remove();
  }
});

test("an order not paid in time is cancelled and its stock released", async ({ page }) => {
  const product = await createTestProduct(admin!, { price: 100000, stock: { M: 2 } });
  const email = uniqueEmail("e2e-checkout");
  try {
    const dialog = await placeOrder(page, product.slug, email);
    await dialog.getByRole("button", { name: "Close without paying" }).click();
    await expect(page).toHaveURL(/\/order-failed\?order=/);
    expect(await stock(product.variants.M)).toEqual({ on_hand: 2, reserved: 1 });

    await admin!.from("orders").update({ reservation_expires_at: new Date(Date.now() - 60_000).toISOString() }).eq("email", email);
    const main = page.getByRole("main");
    await main.getByRole("button", { name: /^Try again/ }).click();
    // Either this click releases it, or a concurrent release (any new order, the reconciliation
    // job) already did: both are correct and say so.
    await expect(
      main.getByText(/^(The time to pay for this order ran out, so it was cancelled|This order was cancelled because it wasn't paid in time)\. Your cart is still saved\.$/),
    ).toBeVisible();
    expect(await order(email)).toMatchObject({ status: "cancelled", stock_state: "released" });
    expect(await stock(product.variants.M)).toEqual({ on_hand: 2, reserved: 0 });

    await page.reload();
    await expect(main.getByRole("status")).toContainText("was cancelled because it wasn't paid in time");
    await expect(main.getByText("No money was taken.")).toBeVisible();
    await expect(page.getByRole("button", { name: /^Open cart, 1 item/ })).toBeVisible();
  } finally {
    await deleteTestOrders(admin!, email);
    await product.remove();
  }
});
