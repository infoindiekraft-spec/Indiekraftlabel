import { expect, test, type Page } from "@playwright/test";
import { uniqueEmail } from "./helpers/mailpit";
import { signInAsStaff, STAFF_PASSWORD } from "./helpers/staff";
import { createConfirmedUser, signInViaUi, testAdmin } from "./helpers/supabase-admin";
import { deleteTestOrders } from "./helpers/test-orders";
import { asNewVisitor } from "./helpers/visitor";

/*
 * P6.4 support requests: the contact form opens a ticket (linking an order only when it
 * matches), signed-in customers follow and reply under Account › Support, and staff work the
 * queue in Admin › Support, including the Help chat behind assistant tickets.
 */
const admin = testAdmin();
test.beforeEach(async ({ page }, info) => {
  if (!info.title.startsWith("sample mode")) test.skip(!admin, "Support needs the local Supabase stack");
  await asNewVisitor(page);
});
// Only this worker's tickets: the other project runs the same file at the same time.
const used: string[] = [];
const mail = (prefix: string) => {
  const e = uniqueEmail(prefix);
  used.push(e);
  return e;
};
test.afterAll(async () => {
  if (admin && used.length) await admin.from("support_tickets").delete().in("email", used);
});

async function fillForm(page: Page, values: { email?: string; category: string; order?: string; subject: string; message: string }) {
  const form = page.getByRole("form", { name: "Send us a message" });
  if (values.email !== undefined) await form.getByRole("textbox", { name: "Email" }).fill(values.email);
  await form.getByLabel("What is it about?").selectOption({ label: values.category });
  if (values.order) await form.getByRole("textbox", { name: "Order number (optional)" }).fill(values.order);
  await form.getByRole("textbox", { name: "Subject" }).fill(values.subject);
  await form.getByRole("textbox", { name: "Message" }).fill(values.message);
  await form.getByRole("button", { name: "Send message" }).click();
}
const sentNumber = async (page: Page) => (await page.getByRole("status").filter({ hasText: /Your request TK-\d+/ }).innerText()).match(/TK-\d+/)![0];

test.describe("guest requests", () => {
  const email = mail("e2e-support-guest");
  let orderNumber = "";
  test.beforeAll(async () => {
    if (!admin) return;
    const { data, error } = await admin
      .from("orders")
      .insert({ email, phone: "+919800011122", status: "confirmed", payment_status: "captured", shipping_address: { name: "Support Guest", city: "Kochi", pincode: "682001" }, subtotal_paise: 99900, total_paise: 99900, tax_inclusive: true, gst_rate_bp: 500 })
      .select("order_number")
      .single();
    if (error) throw error;
    orderNumber = data.order_number;
  });
  test.afterAll(async () => {
    if (admin) await deleteTestOrders(admin, email);
  });

  test("a guest's request links the order only when the email matches it", async ({ page }) => {
    await page.goto("/contact");
    // Mistakes are shown next to the fields and nothing typed is lost.
    await fillForm(page, { email, category: "Delivery or tracking", order: "12345", subject: "Late", message: "Short" });
    const form = page.getByRole("form", { name: "Send us a message" });
    await expect(form.getByText("Order numbers look like IK-2026-000123.")).toBeVisible();
    await expect(form.getByText(/at least 10 characters/)).toBeVisible();
    await expect(form.getByRole("textbox", { name: "Subject" })).toHaveValue("Late");

    await form.getByRole("textbox", { name: "Order number (optional)" }).fill(orderNumber.toLowerCase());
    await form.getByRole("textbox", { name: "Message" }).fill("My parcel has not moved for three days.");
    await form.getByRole("button", { name: "Send message" }).click();
    const matched = await sentNumber(page);
    await expect(page.getByText(/We'll reply by email\. Keep the request number/)).toBeVisible();
    const { data: t1 } = await admin!.from("support_tickets").select("order_id, created_via, description, orders (order_number)").eq("ticket_number", matched).single();
    expect(t1).toMatchObject({ created_via: "form", orders: { order_number: orderNumber }, description: "My parcel has not moved for three days." });

    // Someone else's email with the same order number: saved, but not linked or confirmed.
    await page.goto("/contact");
    const other = mail("e2e-support-stranger");
    await fillForm(page, { email: other, category: "An order", order: orderNumber, subject: "Status", message: "What is the status of this order?" });
    const unmatched = await sentNumber(page);
    const { data: t2 } = await admin!.from("support_tickets").select("order_id, description").eq("ticket_number", unmatched).single();
    expect(t2?.order_id).toBeNull();
    expect(t2?.description).toContain(`Order number given (not matched to this email): ${orderNumber}`);
  });
});

test("a customer and staff talk through a request until it is closed", async ({ page }) => {
  const email = mail("e2e-support-customer");
  await createConfirmedUser(admin!, email, STAFF_PASSWORD);
  await signInViaUi(page, email, STAFF_PASSWORD, "/contact");
  await expect(page.getByText(`We'll reply to ${email}, the email on your account.`)).toBeVisible();
  await fillForm(page, { category: "Exchange or size swap", subject: "Swap to size L", message: "The M is tight. Can I swap it for an L?" });
  const number = await sentNumber(page);
  await page.getByRole("link", { name: "Account › Support" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Swap to size L" })).toBeVisible();
  await page.getByRole("link", { name: "← All requests" }).click();
  await expect(page.getByRole("list", { name: "Support requests" }).getByRole("link", { name: "Swap to size L" })).toBeVisible();

  // Staff answer from the queue.
  await page.context().clearCookies();
  await signInAsStaff(page, admin!, "staff", "/admin/support");
  await page.getByRole("textbox", { name: "Search" }).fill(number);
  await page.getByRole("button", { name: "Search" }).click();
  const row = page.getByRole("list", { name: "Support requests" }).getByRole("listitem").filter({ hasText: number });
  await expect(row.getByText("Customer replied")).toBeVisible();
  await row.getByRole("link", { name: "Swap to size L" }).click();
  await expect(page.getByText("TEST/MOCK email: your reply goes to the local test inbox, not to the customer.")).toBeVisible();
  await page.getByRole("textbox", { name: "Message to the customer" }).fill("Yes. Please send the M back unworn with tags.");
  await page.getByRole("button", { name: "Add reply" }).click();
  await expect(page.getByText("Reply added to the request.")).toBeVisible();
  await expect(page.getByText("Waiting on customer").first()).toBeVisible();

  // The customer sees the team's answer and replies; the request is back in the queue.
  await page.context().clearCookies();
  await signInViaUi(page, email, STAFF_PASSWORD, `/account/support/${number}`);
  await expect(page.getByText("Waiting for your reply")).toBeVisible();
  await expect(page.getByRole("list", { name: "Messages" }).getByText("Indiekraft team")).toBeVisible();
  await page.getByRole("textbox", { name: "Your reply" }).fill("Thanks, sending it today.");
  await page.getByRole("button", { name: "Send reply" }).click();
  await expect(page.getByText("Reply sent.")).toBeVisible();
  await expect(page.getByRole("list", { name: "Messages" }).getByText("Thanks, sending it today.")).toBeVisible();
  const { data: t } = await admin!.from("support_tickets").select("id, status").eq("ticket_number", number).single();
  expect(t?.status).toBe("open");

  // Staff close it with a note; the audit log records it and the customer can no longer reply.
  await page.context().clearCookies();
  await signInAsStaff(page, admin!, "staff", `/admin/support/${t!.id}`);
  const status = page.getByRole("region", { name: "Status" });
  await status.getByLabel("Set status").selectOption("closed");
  await status.getByRole("textbox", { name: "Internal notes" }).fill("Exchange agreed.");
  await status.getByRole("button", { name: "Save status" }).click();
  await expect(status.getByText("Saved.")).toBeVisible();
  const { data: audit } = await admin!.from("audit_logs").select("action").eq("entity_id", t!.id);
  expect(audit?.map((a) => a.action)).toContain("ticket.status");
  await page.context().clearCookies();
  await signInViaUi(page, email, STAFF_PASSWORD, `/account/support/${number}`);
  await expect(page.getByText(/This request is closed/)).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Your reply" })).toHaveCount(0);
  await expect(page.getByText("Exchange agreed.")).toHaveCount(0);
});

test("customers cannot open each other's requests", async ({ page }) => {
  const owner = mail("e2e-support-owner");
  const ownerId = await createConfirmedUser(admin!, owner, STAFF_PASSWORD);
  const { data, error } = await admin!.from("support_tickets").insert({ user_id: ownerId, email: owner, category: "other", subject: "Private", description: "Mine only" }).select("ticket_number").single();
  if (error) throw error;
  const other = mail("e2e-support-other");
  await createConfirmedUser(admin!, other, STAFF_PASSWORD);
  await signInViaUi(page, other, STAFF_PASSWORD, "/account/support");
  await expect(page.getByText("You have no support requests.")).toBeVisible();
  // The page streams, so the not-found answer arrives as the page body rather than a 404 status.
  await page.goto(`/account/support/${data.ticket_number}`);
  await expect(page.getByRole("heading", { name: "This page could not be found." })).toBeVisible();
  await expect(page.getByText("Mine only")).toHaveCount(0);
});

test("staff see the Help chat behind an assistant ticket", async ({ page }) => {
  await page.goto("/about");
  await page.getByRole("button", { name: "Get help" }).click();
  const panel = page.getByRole("dialog", { name: "Indiekraft Help" });
  const reply = mail("e2e-support-chat");
  await panel.getByLabel("Message Indiekraft Help").fill(`I want to talk to a human, reply to ${reply}`);
  await panel.getByRole("button", { name: "Send" }).click();
  const card = panel.getByRole("group", { name: /^Ticket / });
  await expect(card).toBeVisible();
  // Guests get no account link.
  await expect(card.getByRole("link")).toHaveCount(0);
  const number = (await card.innerText()).match(/TK-\d+/)![0];
  const { data: t } = await admin!.from("support_tickets").select("id").eq("ticket_number", number).single();

  await signInAsStaff(page, admin!, "staff", `/admin/support/${t!.id}`);
  const chat = page.getByRole("region", { name: "Help chat before this request" });
  await expect(chat.getByText(`I want to talk to a human, reply to ${reply}`)).toBeVisible();
  await expect(chat.getByText("Opened this request · done")).toBeVisible();
  // A guest: replies reach them by email (here the local test inbox).
  await expect(page.getByRole("link", { name: reply }).first()).toBeVisible();
  await expect(page.getByText("TEST/MOCK email: your reply goes to the local test inbox, not to the customer.")).toBeVisible();
});

test("sample mode: the message form explains it is unavailable", async ({ page }) => {
  test.skip(!!admin, "Runs only without Supabase");
  await page.goto("/contact");
  await expect(page.getByText("The message form isn't available in this preview.", { exact: false })).toBeVisible();
  await expect(page.getByRole("form", { name: "Send us a message" })).toHaveCount(0);
});
