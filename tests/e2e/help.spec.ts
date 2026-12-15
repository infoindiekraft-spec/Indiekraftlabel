import { expect, test, type Page } from "@playwright/test";
import { deleteTestOrders } from "./helpers/test-orders";
import { testAdmin } from "./helpers/supabase-admin";

/*
 * Indiekraft Help with the labelled mock model (AI_PROVIDER=mock): a guest proves an order
 * with its number and email before seeing it, another chat sees nothing, tickets are opened
 * (never cancellations), and Help stays out of checkout.
 */
const admin = testAdmin();
const rand = () => Math.floor(Math.random() * 250) + 1;
test.beforeEach(async ({ page }, info) => {
  if (!info.title.startsWith("sample mode")) test.skip(!admin, "Help needs the local Supabase stack");
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `10.${rand()}.${rand()}.${rand()}` });
});

async function openHelp(page: Page) {
  await page.getByRole("button", { name: "Get help" }).click();
  const panel = page.getByRole("dialog", { name: "Indiekraft Help" });
  await expect(panel).toBeVisible();
  return panel;
}
async function ask(page: Page, text: string) {
  const panel = page.getByRole("dialog", { name: "Indiekraft Help" });
  await panel.getByLabel("Message Indiekraft Help").fill(text);
  await panel.getByRole("button", { name: "Send" }).click();
}

test.describe("with a guest order", () => {
  const email = `e2e-help-guest-${Date.now()}-${rand()}@example.com`;
  let orderNumber = "";
  test.beforeAll(async () => {
    if (!admin) return;
    const { data, error } = await admin
      .from("orders")
      .insert({
        email,
        phone: "+919811122233",
        status: "confirmed",
        payment_status: "captured",
        shipping_address: { name: "Help Guest", city: "Jaipur", pincode: "302001" },
        subtotal_paise: 149900,
        total_paise: 149900,
        tax_inclusive: true,
        gst_rate_bp: 500,
      })
      .select("id, order_number")
      .single();
    if (error) throw error;
    orderNumber = data.order_number;
    const { error: ie } = await admin.from("order_items").insert({
      order_id: data.id, product_name: "Help Guest Kurta", sku: `E2E-HELPG-${Date.now()}`, size: "L", colour: "Rust",
      unit_price_paise: 149900, quantity: 1, line_total_paise: 149900,
    });
    if (ie) throw ie;
  });
  test.afterAll(async () => {
    if (!admin) return;
    await admin.from("support_tickets").delete().like("email", "e2e-help-%");
    await deleteTestOrders(admin, email);
  });

  test("shows an order only after the guest proves it, in that chat only", async ({ page }) => {
    await page.goto("/");
    const panel = await openHelp(page);

    // The number alone reveals nothing, not even whether the order exists.
    await ask(page, `Where is ${orderNumber}?`);
    await expect(panel.getByText(/No order with that number is available/)).toBeVisible();
    await expect(panel.getByText("Test replies, not the real assistant.")).toBeVisible();
    await expect(panel.getByRole("group", { name: `Order ${orderNumber}` })).toHaveCount(0);

    await ask(page, `${orderNumber} ${email.toUpperCase()}`);
    await expect(panel.getByText(`[TEST/MOCK] Order ${orderNumber} is confirmed.`)).toBeVisible();
    const card = panel.getByRole("group", { name: `Order ${orderNumber}` });
    await expect(card).toContainText("₹1,499");
    // Guests get no account link.
    await expect(card.getByRole("link", { name: "View order" })).toHaveCount(0);

    // A new chat has proved nothing.
    await panel.getByRole("button", { name: "New chat" }).click();
    await ask(page, `Status of ${orderNumber}`);
    await expect(panel.getByText(/No order with that number is available/)).toBeVisible();
    await expect(panel.getByRole("group", { name: `Order ${orderNumber}` })).toHaveCount(0);
  });

  test("opens a ticket for a cancellation instead of cancelling", async ({ page }) => {
    await page.goto("/about");
    const panel = await openHelp(page);
    await ask(page, `Please cancel ${orderNumber}, reply to e2e-help-reply@example.com`);
    const ticket = panel.getByRole("group", { name: /^Ticket / });
    await expect(ticket).toBeVisible();
    await expect(panel.getByText(/^\[TEST\/MOCK\] I've opened ticket .+\. The team will reply by email\.$/)).toBeVisible();
    const { data } = await admin!.from("orders").select("status").eq("order_number", orderNumber).single();
    expect(data?.status).toBe("confirmed");
  });
});

test("the contact page opens Help", async ({ page }) => {
  await page.goto("/contact");
  await page.getByRole("button", { name: "Chat with Indiekraft Help" }).click();
  await expect(page.getByRole("dialog", { name: "Indiekraft Help" })).toBeVisible();
});

test("sits above the stylist on shopping pages and stays out of checkout", async ({ page }) => {
  await page.goto("/collections/all");
  const help = page.getByRole("button", { name: "Get help" });
  const stylist = page.getByRole("button", { name: "Ask the stylist" });
  await expect(help).toBeVisible();
  await expect(stylist).toBeVisible();
  const [h, s] = [await help.boundingBox(), await stylist.boundingBox()];
  expect(h!.y + h!.height).toBeLessThanOrEqual(s!.y);
  await page.goto("/checkout");
  await expect(page.getByRole("heading").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Get help" })).toHaveCount(0);
});

test("sample mode: no Help without the database (it answers only from real store data)", async ({ page }) => {
  test.skip(!!admin, "Runs only without Supabase");
  await page.goto("/contact");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Get help" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Chat with Indiekraft Help" })).toHaveCount(0);
});
