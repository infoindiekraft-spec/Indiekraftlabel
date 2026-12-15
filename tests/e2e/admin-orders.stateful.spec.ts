import { expect, test, type Page } from "@playwright/test";
import { uniqueEmail } from "./helpers/mailpit";
import { signInAsStaff, STAFF_PASSWORD } from "./helpers/staff";
import { createConfirmedUser, signInViaUi, testAdmin } from "./helpers/supabase-admin";
import { deleteTestOrders, placePaidOrder } from "./helpers/test-orders";
import { createTestProduct } from "./helpers/test-product";
import { asNewVisitor } from "./helpers/visitor";

/*
 * P5.6 order operations: staff move an order along and add tracking the customer sees; staff
 * cancel with a reason; a customer asks for a return, staff approve and receive it (stock
 * comes back) and an admin refunds it with the TEST/MOCK provider; customers are listed.
 */
const admin = testAdmin();
test.beforeEach(async ({ page }) => {
  test.skip(!admin, "Admin orders need the local Supabase stack");
  await asNewVisitor(page);
});

async function openOrder(page: Page, orderNumber: string) {
  await page.goto(`/admin/orders?q=${orderNumber}`);
  await page.getByRole("list", { name: "Orders" }).getByRole("link", { name: orderNumber }).click();
  await expect(page.getByRole("heading", { level: 1, name: orderNumber })).toBeVisible();
}

const step = (page: Page) => page.getByRole("region", { name: "Next step" });

async function signOut(page: Page) {
  await page.context().clearCookies();
}

test("staff fulfil an order, add tracking and the shipment follows the order", async ({ page }) => {
  const product = await createTestProduct(admin!, { price: 129900, stock: { M: 3 } });
  const email = uniqueEmail("e2e-checkout");
  try {
    const order = await placePaidOrder(page, admin!, product.slug, email);
    await signOut(page);
    await signInAsStaff(page, admin!, "staff", "/admin/orders");
    await openOrder(page, order.order_number);
    // Staff can't refund.
    await expect(page.getByRole("region", { name: "Refund", exact: true })).toHaveCount(0);

    await step(page).getByRole("textbox", { name: "Note (optional)" }).fill("Picking now");
    await step(page).getByRole("button", { name: "Start processing" }).click();
    await expect(page.getByRole("status")).toHaveText("Marked as processing.");
    await step(page).getByRole("button", { name: "Mark packed" }).click();
    await expect(page.getByRole("status")).toHaveText("Marked as packed.");

    const tracking = page.getByRole("region", { name: "Tracking" });
    await tracking.getByRole("textbox", { name: "Courier" }).fill("Test Courier");
    await tracking.getByRole("textbox", { name: "Tracking (AWB) number" }).fill("x");
    await tracking.getByRole("textbox", { name: "Tracking link" }).fill("http://insecure.example");
    await tracking.getByRole("button", { name: "Add tracking" }).click();
    await expect(tracking.getByText("Enter the tracking (AWB) number", { exact: false }).last()).toBeVisible();
    await expect(tracking.getByText("Use a full https:// link", { exact: false }).last()).toBeVisible();
    await tracking.getByRole("textbox", { name: "Tracking (AWB) number" }).fill(`AWB${Date.now()}`);
    await tracking.getByRole("textbox", { name: "Tracking link" }).fill("https://tracking.example/parcel");
    await tracking.getByRole("button", { name: "Add tracking" }).click();
    await expect(tracking.getByRole("status")).toHaveText("Tracking saved. The customer sees it on their order.");

    await step(page).getByRole("button", { name: "Mark shipped" }).click();
    await expect(page.getByRole("status").first()).toHaveText("Marked as shipped.");
    await step(page).getByRole("button", { name: "Mark delivered" }).click();
    await expect(page.getByText("Shipment: Delivered", { exact: false })).toBeVisible();
    await expect(page.getByRole("region", { name: "History" })).toContainText("Picking now");

    const { data: shipment } = await admin!.from("shipments").select("status, courier, shipped_at, delivered_at").eq("order_id", order.id).single();
    expect(shipment).toMatchObject({ status: "delivered", courier: "Test Courier" });
    expect(shipment?.shipped_at).toBeTruthy();
    expect(shipment?.delivered_at).toBeTruthy();
    const { data: log } = await admin!.from("audit_logs").select("action").eq("entity_id", order.id);
    expect(log?.map((l) => l.action)).toEqual(expect.arrayContaining(["order.status", "shipment.save"]));
  } finally {
    await deleteTestOrders(admin!, email);
    await product.remove();
  }
});

test("staff cancel an order with a reason and its stock goes back on sale", async ({ page }) => {
  const product = await createTestProduct(admin!, { price: 99900, stock: { M: 1 } });
  const email = uniqueEmail("e2e-checkout");
  try {
    const order = await placePaidOrder(page, admin!, product.slug, email);
    await signOut(page);
    await signInAsStaff(page, admin!, "staff", "/admin/orders");
    await openOrder(page, order.order_number);
    await step(page).getByRole("button", { name: "Cancel order…" }).click();
    await step(page).getByRole("button", { name: "Cancel order" }).click();
    await expect(step(page).getByText("Write the reason for cancelling.").last()).toBeVisible();
    await step(page).getByRole("textbox", { name: "Reason for cancelling" }).fill("Customer asked to cancel");
    await step(page).getByRole("button", { name: "Cancel order" }).click();
    await expect(page.getByRole("main").getByText("Cancelled", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("region", { name: "History" })).toContainText("Customer asked to cancel");
    const { data: stock } = await admin!.from("inventory").select("on_hand").eq("variant_id", product.variants.M).single();
    expect(stock?.on_hand).toBe(1);
  } finally {
    await deleteTestOrders(admin!, email);
    await product.remove();
  }
});

test("a customer returns an item; staff receive it and an admin refunds it (test/mock)", async ({ page }) => {
  const product = await createTestProduct(admin!, { price: 150000, stock: { M: 2 } });
  const email = uniqueEmail("e2e-checkout");
  try {
    // A delivered order on the customer's account, with a 7-day return window.
    const order = await placePaidOrder(page, admin!, product.slug, email);
    const userId = await createConfirmedUser(admin!, email, STAFF_PASSWORD);
    await admin!.from("orders").update({ user_id: userId }).eq("id", order.id);
    for (const s of ["processing", "packed", "shipped", "delivered"] as const) {
      const { error } = await admin!.rpc("transition_order_status", { p_order_id: order.id, p_status: s });
      expect(error).toBeNull();
    }
    await admin!.from("store_settings").update({ return_window_days: 7 }).eq("id", true);

    await signOut(page);
    await signInViaUi(page, email, STAFF_PASSWORD, `/account/orders/${order.order_number}`);
    const ret = page.getByRole("region", { name: "Return", exact: true });
    await expect(ret).toContainText("You can ask to return items until");
    await ret.getByRole("button", { name: "Request a return" }).click();
    await ret.getByRole("button", { name: "Send return request" }).click();
    await expect(ret.getByRole("alert")).toHaveText("Choose at least one item to return.");
    await ret.getByRole("checkbox").check();
    await ret.getByRole("textbox", { name: "Why are you returning it?" }).fill("Too big");
    await ret.getByRole("button", { name: "Send return request" }).click();
    // One item, so the form gives way to the request's state.
    await expect(ret).toContainText("We'll review it and update this page.");
    await page.reload();
    await expect(page.getByRole("region", { name: "Returns", exact: true })).toContainText("Requested");

    await signOut(page);
    await signInAsStaff(page, admin!, "admin", "/admin/orders");
    await openOrder(page, order.order_number);
    const returns = page.getByRole("region", { name: "Returns", exact: true });
    await returns.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(returns.getByRole("status")).toHaveText("Return approved.");
    await returns.getByRole("button", { name: "Mark received" }).click();
    await expect(returns.getByRole("status")).toHaveText("Return received.");
    const { data: stock } = await admin!.from("inventory").select("on_hand").eq("variant_id", product.variants.M).single();
    expect(stock?.on_hand).toBe(2);

    await page.reload();
    const refund = page.getByRole("region", { name: "Refund", exact: true });
    await expect(refund).toContainText("Left to refund: ₹1,500");
    await expect(refund.getByRole("textbox", { name: "Amount (₹)" }).first()).toHaveValue("1500");
    await refund.getByRole("textbox", { name: "Amount (₹)" }).first().fill("2000");
    await expect(refund.getByText("Enter an amount from ₹1 to ₹1,500.", { exact: false })).toBeVisible();
    await refund.getByRole("textbox", { name: "Amount (₹)" }).first().fill("1500");
    await refund.getByRole("button", { name: "Refund (test/mock)" }).click();
    await expect(refund.getByRole("alert")).toContainText("Refund ₹1,500 to the customer (TEST/MOCK, no money moves)?");
    await refund.getByRole("button", { name: "Yes, refund ₹1,500" }).click();
    await expect(page.getByRole("status").filter({ hasText: "TEST/MOCK refund" })).toHaveText("TEST/MOCK refund of ₹1,500 completed (no money moved).");
    await expect(refund).toContainText("Fully refunded.");

    const { data: done } = await admin!.from("orders").select("status, payment_status").eq("id", order.id).single();
    expect(done).toEqual({ status: "refunded", payment_status: "refunded" });

    await signOut(page);
    await signInViaUi(page, email, STAFF_PASSWORD, `/account/orders/${order.order_number}`);
    await expect(page.getByRole("region", { name: "Returns", exact: true })).toContainText("Refunded");
    const refunds = page.getByRole("region", { name: "Refunds", exact: true });
    await expect(refunds).toContainText("₹1,500");
    await expect(refunds).toContainText("Test / mock refund");

    // The customer is listed for staff, with the order.
    await signOut(page);
    await signInAsStaff(page, admin!, "staff", `/admin/customers?q=${encodeURIComponent(email)}`);
    await page.getByRole("list", { name: "Customers" }).getByRole("link", { name: email }).click();
    await expect(page.getByRole("region", { name: /^Orders/ })).toContainText(order.order_number);
  } finally {
    // The window is left set: the desktop and mobile runs share it. Global setup clears it.
    await deleteTestOrders(admin!, email);
    await product.remove();
  }
});
