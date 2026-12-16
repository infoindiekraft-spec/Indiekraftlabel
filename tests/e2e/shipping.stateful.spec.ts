import { expect, test, type Browser, type Page } from "@playwright/test";
import { uniqueEmail } from "./helpers/mailpit";
import { signInAsStaff } from "./helpers/staff";
import { testAdmin } from "./helpers/supabase-admin";
import { deleteTestOrders, placePaidOrder } from "./helpers/test-orders";
import { createTestProduct } from "./helpers/test-product";
import { asNewVisitor } from "./helpers/visitor";

/*
 * P7.3 courier shipments with the TEST/MOCK adapter (the e2e server has no Shiprocket values):
 * staff book a courier from the order page, courier webhooks move the order along, and customers
 * follow it on the tracking pages, by order number plus email, or directly from the browser that
 * placed it. Nothing here reaches a real courier.
 */
const admin = testAdmin();
const TOKEN = "e2e-courier-token-not-real"; // playwright.config.ts webServer env
test.beforeEach(async ({ page }) => {
  test.skip(!admin, "Shipping needs the local Supabase stack");
  await asNewVisitor(page);
});

async function staffOnOrder(browser: Browser, orderId: string) {
  const context = await browser.newContext();
  const staff = await context.newPage();
  await signInAsStaff(staff, admin!, "staff", `/admin/orders/${orderId}`);
  await expect(staff.getByRole("heading", { level: 1 })).toBeVisible();
  return { staff, close: () => context.close() };
}

function courierUpdate(page: Page, awb: string, status: string, scans: { date: string; activity: string; label: string; location?: string }[], token = TOKEN) {
  return page.request.post("/api/webhooks/courier-updates", {
    headers: { "x-api-key": token },
    data: {
      awb,
      courier_name: "TEST/MOCK courier",
      current_status: status,
      shipment_status: status,
      etd: "2026-12-30 18:00:00",
      delivered_date: status === "DELIVERED" ? scans.at(-1)!.date : "",
      scans: scans.map((s) => ({ date: s.date, activity: s.activity, location: s.location ?? "Pune", "sr-status-label": s.label })),
    },
  });
}

test("staff book the test courier; courier updates move the order; customers track it", async ({ page, browser }) => {
  const product = await createTestProduct(admin!, { price: 129900, stock: { M: 3 } });
  const email = uniqueEmail("e2e-ship");
  try {
    const order = await placePaidOrder(page, admin!, product.slug, email);
    const { staff, close } = await staffOnOrder(browser, order.id);
    try {
      const courier = staff.getByRole("region", { name: "Courier" });
      await expect(courier).toContainText("TEST/MOCK courier (nothing is really booked)");
      await courier.getByRole("button", { name: "Book TEST/MOCK courier" }).click();
      await expect(courier.getByRole("status")).toContainText(/Courier booked: TEST\/MOCK courier, AWB MOCK\w+\. Pickup requested\./);
      await expect(courier).toContainText("TEST/MOCK shipment · no courier booked");
      await expect(courier).toContainText("Pickup scheduled");
      // Manual tracking steps aside while a courier shipment is live.
      await expect(staff.getByRole("region", { name: "Tracking" })).toHaveCount(0);

      const { data: shipment } = await admin!.from("shipments").select("awb, status").eq("order_id", order.id).neq("provider", "manual").single();
      const awb = shipment!.awb!;

      // A wrong token is refused and changes nothing.
      expect((await courierUpdate(page, awb, "DELIVERED", [{ date: "2026-12-18 10:00:00", activity: "Delivered", label: "DELIVERED" }], "not-the-right-token-xx")).status()).toBe(401);

      expect((await courierUpdate(page, awb, "IN TRANSIT", [
        { date: "2026-12-17 09:00:00", activity: "Shipment picked up", label: "PICKED UP", location: "New Delhi" },
        { date: "2026-12-17 21:00:00", activity: "Reached destination hub", label: "IN TRANSIT" },
      ])).status()).toBe(200);
      await staff.reload();
      await expect(staff.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(staff.getByText("Shipped", { exact: true }).first()).toBeVisible();
      await expect(courier).toContainText("Reached destination hub");

      // The browser that placed the order follows it directly.
      await page.goto(`/track/${order.order_number}`);
      await expect(page.getByText("In transit", { exact: true }).first()).toBeVisible();
      await expect(page.getByText("TEST/MOCK shipment")).toBeVisible();
      await expect(page.getByText("Test tracking, not from a courier.")).toBeVisible();
      await expect(page.getByRole("list", { name: "Tracking updates" }).getByRole("listitem")).toHaveCount(3);
      await expect(page.getByRole("link", { name: "Track with the courier" })).toHaveCount(0);

      expect((await courierUpdate(page, awb, "DELIVERED", [
        { date: "2026-12-18 09:00:00", activity: "Out for delivery", label: "OUT FOR DELIVERY" },
        { date: "2026-12-18 13:45:00", activity: "Delivered to customer", label: "DELIVERED" },
      ])).status()).toBe(200);
      const { data: delivered } = await admin!.from("orders").select("status").eq("id", order.id).single();
      expect(delivered!.status).toBe("delivered");

      // Anyone else: order number plus the email or phone used at checkout. (A fresh network
      // address per run keeps repeated local runs under the hourly lookup limit.)
      await page.context().clearCookies();
      await page.setExtraHTTPHeaders({ "x-forwarded-for": `203.0.113.${Math.floor(Math.random() * 250) + 1}` });
      await page.goto(`/track/${order.order_number}`);
      await expect(page.getByRole("heading", { name: "This page could not be found." })).toBeVisible();
      await page.goto("/");
      await page.getByRole("contentinfo").getByRole("link", { name: "Track your order" }).click();
      await expect(page).toHaveURL(/\/track$/);
      const main = page.getByRole("main");
      await main.getByRole("button", { name: "Track order" }).click();
      await expect(main.getByText("Enter the order number, like IK-2026-000123.")).toBeVisible();
      await main.getByRole("textbox", { name: "Order number" }).fill(order.order_number.toLowerCase());
      await main.getByRole("textbox", { name: "Email or mobile number" }).fill("someone-else@example.com");
      await main.getByRole("button", { name: "Track order" }).click();
      await expect(main.getByRole("alert")).toHaveText(/We couldn't find an order with those details\./);
      // What was typed stays after a failed try.
      await expect(main.getByRole("textbox", { name: "Order number" })).toHaveValue(order.order_number.toLowerCase());
      await main.getByRole("textbox", { name: "Email or mobile number" }).fill("98765 43210");
      await main.getByRole("button", { name: "Track order" }).click();
      await expect(main.getByText("Delivered", { exact: true }).first()).toBeVisible();
      await expect(main.getByText(/^Delivered (Fri|Thu), 18 Dec/)).toBeVisible();
      await expect(main.getByText("Delivered to customer")).toBeVisible();
      await main.getByRole("button", { name: "Track another order" }).click();
      await expect(main.getByRole("textbox", { name: "Order number" })).toHaveValue("");
    } finally {
      await close();
    }
  } finally {
    await deleteTestOrders(admin!, email);
    await product.remove();
  }
});

test("staff cancel a courier shipment before pickup and book again", async ({ page, browser }) => {
  const product = await createTestProduct(admin!, { price: 99900, stock: { M: 3 } });
  const email = uniqueEmail("e2e-ship-cancel");
  try {
    const order = await placePaidOrder(page, admin!, product.slug, email);
    const { staff, close } = await staffOnOrder(browser, order.id);
    try {
      const courier = staff.getByRole("region", { name: "Courier" });
      await courier.getByRole("button", { name: "Book TEST/MOCK courier" }).click();
      await expect(courier).toContainText("Pickup scheduled");
      await courier.getByRole("button", { name: "Refresh tracking" }).click();
      await expect(courier.getByRole("status")).toHaveText("Tracking refreshed.");

      await courier.getByRole("button", { name: "Cancel shipment…" }).click();
      await expect(courier.getByText("Cancel this shipment with the courier? The order itself stays as it is.")).toBeVisible();
      await courier.getByRole("button", { name: "Keep it" }).click();
      await courier.getByRole("button", { name: "Cancel shipment…" }).click();
      await courier.getByRole("button", { name: "Cancel shipment", exact: true }).click();
      await expect(courier.getByRole("status")).toHaveText("Shipment cancelled with the courier. You can book again.");
      await expect(courier.getByRole("button", { name: "Book TEST/MOCK courier" })).toBeVisible();
      const { data } = await admin!.from("orders").select("status").eq("id", order.id).single();
      expect(data!.status).toBe("confirmed");

      await courier.getByRole("button", { name: "Book TEST/MOCK courier" }).click();
      await expect(courier).toContainText("Pickup scheduled");
      await expect
        .poll(async () => (await admin!.from("shipments").select("status").eq("order_id", order.id).order("created_at")).data?.map((r) => r.status))
        .toEqual(["cancelled", "pickup_scheduled"]);
    } finally {
      await close();
    }
  } finally {
    await deleteTestOrders(admin!, email);
    await product.remove();
  }
});
