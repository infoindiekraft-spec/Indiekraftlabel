import { expect, test, type Page } from "@playwright/test";
import { uniqueEmail } from "./helpers/mailpit";
import { testAdmin } from "./helpers/supabase-admin";
import { deleteTestOrders } from "./helpers/test-orders";
import { createTestProduct } from "./helpers/test-product";
import { asNewVisitor } from "./helpers/visitor";

/*
 * The order status machine seen by the customer: a paid order moves along its delivery
 * path as staff work on it (transition_order_status, called here with the service role in
 * place of the P5 admin screens), and a staff cancellation puts the stock back and tells the
 * customer about their refund.
 */
const admin = testAdmin();
test.beforeEach(async ({ page }) => {
  test.skip(!admin, "Order status needs the local Supabase stack");
  await asNewVisitor(page);
});

async function paidOrder(page: Page, slug: string, email: string) {
  await page.goto(`/products/${slug}`);
  await page.locator("fieldset", { hasText: "Size" }).locator("label", { hasText: /^M$/ }).click();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByRole("button", { name: /^Open cart, 1 item/ })).toBeVisible();
  await page.goto("/checkout");
  const main = page.getByRole("main");
  await main.getByRole("textbox", { name: "Email" }).fill(email);
  await main.getByRole("textbox", { name: "Full name" }).fill("Status Tester");
  await main.getByRole("textbox", { name: "Mobile number" }).fill("9876543210");
  await main.getByRole("textbox", { name: "House number, building, street" }).fill("3 Test Lane");
  await main.getByRole("textbox", { name: "PIN code" }).fill("560001");
  await main.getByRole("textbox", { name: "City" }).fill("Bengaluru");
  await main.getByLabel("State").selectOption("Karnataka");
  await main.getByRole("button", { name: /^Place order/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Pay (test)" }).click();
  await expect(page).toHaveURL(/\/order-success\?order=/);
  const { data, error } = await admin!.from("orders").select("id, order_number").eq("email", email).single();
  if (error) throw error;
  return data;
}

async function move(orderId: string, status: "processing" | "packed" | "shipped" | "cancelled" | "delivered", note?: string) {
  const { data, error } = await admin!.rpc("transition_order_status", { p_order_id: orderId, p_status: status, ...(note ? { p_note: note } : {}) });
  return { data, error };
}

const progress = (page: Page) => page.getByRole("list", { name: "Order progress" });

test("a paid order shows its progress, and a staff cancellation restocks and promises a refund", async ({ page }) => {
  const product = await createTestProduct(admin!, { price: 100000, stock: { M: 2 } });
  const email = uniqueEmail("e2e-checkout");
  try {
    const order = await paidOrder(page, product.slug, email);
    const main = page.getByRole("main");
    await expect(progress(page).locator("[aria-current=step]")).toHaveText(/Confirmed/);
    await expect(main.getByText("You checked out as a guest")).toBeVisible();

    expect((await move(order.id, "processing", "Picking")).error).toBeNull();
    expect((await move(order.id, "packed")).error).toBeNull();
    await page.reload();
    await expect(progress(page).locator("[aria-current=step]")).toHaveText(/Packed/);

    // Illegal moves are refused and change nothing.
    expect((await move(order.id, "delivered")).error?.message).toBe("transition_not_allowed");
    expect((await move(order.id, "cancelled")).error?.message).toBe("reason_required");

    const { data: before } = await admin!.from("inventory").select("on_hand, reserved").eq("variant_id", product.variants.M).single();
    expect(before).toEqual({ on_hand: 1, reserved: 0 });
    expect((await move(order.id, "cancelled", "Damaged in packing")).data).toBe("cancelled");
    const { data: after } = await admin!.from("inventory").select("on_hand, reserved").eq("variant_id", product.variants.M).single();
    expect(after).toEqual({ on_hand: 2, reserved: 0 });

    // The confirmation now sends the customer to the cancellation, with the refund promise.
    await page.reload();
    await expect(page).toHaveURL(/\/order-failed\?order=/);
    await expect(main.getByRole("heading", { level: 1 })).toHaveText("Order cancelled");
    await expect(main.getByRole("status")).toHaveText(`Order ${order.order_number} has been cancelled.`);
    await expect(main.getByText("Your payment will be refunded in full to the original payment method.", { exact: false })).toBeVisible();
    await expect(main.getByRole("button", { name: /Pay/ })).toHaveCount(0);

    const { data: history } = await admin!.from("order_status_history").select("to_status, note").eq("order_id", order.id);
    expect(history).toEqual(
      expect.arrayContaining([
        { to_status: "processing", note: "Picking" },
        { to_status: "cancelled", note: "Damaged in packing" },
      ]),
    );
  } finally {
    await deleteTestOrders(admin!, email);
    await product.remove();
  }
});
