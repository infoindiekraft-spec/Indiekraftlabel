import { createHmac, randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { uniqueEmail } from "./helpers/mailpit";
import { testAdmin } from "./helpers/supabase-admin";
import { deleteTestOrders } from "./helpers/test-orders";
import { createTestProduct } from "./helpers/test-product";
import { asNewVisitor } from "./helpers/visitor";

// Must match the e2e web server's env in playwright.config.ts (test-only values).
const WEBHOOK_SECRET = "e2e-webhook-secret-not-real";
const CRON_SECRET = "e2e-cron-secret-not-real-0123456789";

const admin = testAdmin();
test.beforeEach(async ({ page }) => {
  test.skip(!admin, "Webhooks need the local Supabase stack");
  await asNewVisitor(page);
});

/** Places an order and closes the payment window, so only the webhook can confirm it. */
async function abandonedOrder(page: Page, slug: string, email: string) {
  await page.goto(`/products/${slug}`);
  await page.locator("fieldset", { hasText: "Size" }).locator("label", { hasText: /^M$/ }).click();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByRole("button", { name: /^Open cart, 1 item/ })).toBeVisible();
  await page.goto("/checkout");
  const main = page.getByRole("main");
  await main.getByRole("textbox", { name: "Email" }).fill(email);
  await main.getByRole("textbox", { name: "Full name" }).fill("Hook Tester");
  await main.getByRole("textbox", { name: "Mobile number" }).fill("9876543210");
  await main.getByRole("textbox", { name: "House number, building, street" }).fill("2 Test Lane");
  await main.getByRole("textbox", { name: "PIN code" }).fill("560001");
  await main.getByRole("textbox", { name: "City" }).fill("Bengaluru");
  await main.getByLabel("State").selectOption("Karnataka");
  await main.getByRole("button", { name: /^Place order/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Close without paying" }).click();
  await expect(page).toHaveURL(/\/order-failed\?order=/);
  const { data, error } = await admin!.from("orders").select("id, order_number, payments (provider_order_id, amount_paise)").eq("email", email).single();
  if (error) throw error;
  return { orderNumber: data.order_number, providerOrderId: data.payments[0].provider_order_id, amount: data.payments[0].amount_paise };
}

function send(request: APIRequestContext, body: unknown, { eventId = `evt_${randomUUID()}`, secret = WEBHOOK_SECRET } = {}) {
  const raw = JSON.stringify(body);
  return request.post("/api/webhooks/razorpay", {
    data: raw,
    headers: {
      "content-type": "application/json",
      "x-razorpay-signature": createHmac("sha256", secret).update(raw).digest("hex"),
      "x-razorpay-event-id": eventId,
    },
  });
}

const paymentEvent = (event: string, providerOrderId: string, amount: number, extra: Record<string, unknown> = {}) => ({
  event,
  created_at: Math.floor(Date.now() / 1000),
  payload: { payment: { entity: { id: `pay_${randomUUID().slice(0, 12)}`, order_id: providerOrderId, amount, currency: "INR", method: "upi", ...extra } } },
});

async function orderState(email: string) {
  const { data } = await admin!.from("orders").select("status, payment_status, stock_state, payments (status, method, refund_id)").eq("email", email).single();
  return data;
}

test("a webhook confirms a payment the browser never reported, exactly once", async ({ page, request }) => {
  const product = await createTestProduct(admin!, { price: 100000, stock: { M: 2 } });
  const email = uniqueEmail("e2e-checkout");
  try {
    const { providerOrderId, amount, orderNumber } = await abandonedOrder(page, product.slug, email);

    // Forged or tampered deliveries are refused before anything is read.
    expect((await send(request, paymentEvent("payment.captured", providerOrderId, amount), { secret: "wrong" })).status()).toBe(400);
    expect((await orderState(email))?.status).toBe("pending_payment");

    const event = paymentEvent("payment.captured", providerOrderId, amount, { status: "captured" });
    const first = await send(request, event, { eventId: "evt_same" + randomUUID() });
    expect(first.status()).toBe(200);
    expect(await first.json()).toMatchObject({ status: "ok", result: "confirmed" });
    expect(await orderState(email)).toMatchObject({ status: "confirmed", payment_status: "captured", stock_state: "committed", payments: [{ status: "captured", method: "upi" }] });

    // Razorpay redelivers: same event id is a no-op; a different event for the same payment is too.
    const eventId = `evt_${randomUUID()}`;
    expect(await (await send(request, event, { eventId })).json()).toMatchObject({ result: "already_confirmed" });
    expect(await (await send(request, event, { eventId })).json()).toMatchObject({ status: "duplicate" });
    const { data: inv } = await admin!.from("inventory").select("on_hand, reserved").eq("variant_id", product.variants.M).single();
    expect(inv).toEqual({ on_hand: 1, reserved: 0 });

    // The failed page now sends the customer to the confirmation.
    await page.goto(`/order-failed?order=${orderNumber}`);
    await expect(page).toHaveURL(/\/order-success\?order=/);
  } finally {
    await deleteTestOrders(admin!, email);
    await product.remove();
  }
});

test("failed payments are recorded; a payment after expiry is refunded", async ({ page, request }) => {
  const product = await createTestProduct(admin!, { price: 100000, stock: { M: 2 } });
  const email = uniqueEmail("e2e-checkout");
  try {
    const { providerOrderId, amount, orderNumber } = await abandonedOrder(page, product.slug, email);
    await send(request, paymentEvent("payment.failed", providerOrderId, amount, { status: "failed", error_code: "BAD_REQUEST_ERROR", error_description: "Payment declined" }));
    expect(await orderState(email)).toMatchObject({ status: "payment_failed", stock_state: "reserved" });

    // The reservation runs out, then the money arrives anyway.
    await admin!.from("orders").update({ reservation_expires_at: new Date(Date.now() - 60_000).toISOString() }).eq("email", email);
    await admin!.rpc("release_expired_reservations", {});
    const late = await send(request, paymentEvent("payment.captured", providerOrderId, amount, { status: "captured" }));
    expect(await late.json()).toMatchObject({ result: "refund_requested" });
    const state = await orderState(email);
    expect(state).toMatchObject({ status: "refund_initiated", payment_status: "refund_pending", stock_state: "released" });
    const refundId = state!.payments[0].refund_id!;
    expect(refundId).toMatch(/^mock_rfnd_/);

    // Never presented as confirmed: the customer is told the order was cancelled and refunded.
    await page.goto(`/order-success?order=${orderNumber}`);
    await expect(page).toHaveURL(/\/order-failed\?order=/);
    await expect(page.getByRole("main").getByText(/A full refund to the original payment method has been started/)).toBeVisible();

    await send(request, { event: "refund.processed", payload: { refund: { entity: { id: refundId, payment_id: "x", amount, status: "processed" } } } });
    expect(await orderState(email)).toMatchObject({ status: "refunded", payments: [{ status: "refunded" }] });
  } finally {
    await deleteTestOrders(admin!, email);
    await product.remove();
  }
});

test("the reconciliation job needs its secret", async ({ request }) => {
  expect((await request.get("/api/cron/reconcile-payments")).status()).toBe(401);
  expect((await request.get("/api/cron/reconcile-payments", { headers: { authorization: "Bearer wrong" } })).status()).toBe(401);
  const ok = await request.get("/api/cron/reconcile-payments", { headers: { authorization: `Bearer ${CRON_SECRET}` } });
  expect(ok.status()).toBe(200);
  expect(await ok.json()).toEqual(expect.objectContaining({ checked: expect.any(Number), released: expect.any(Number), errors: 0 }));
});
