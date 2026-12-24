import { expect, test } from "@playwright/test";
import { linksIn, mailpitAvailable, messageFor, uniqueEmail } from "./helpers/mailpit";
import { signInAsStaff } from "./helpers/staff";
import { testAdmin } from "./helpers/supabase-admin";
import { deleteTestOrders, placePaidOrder } from "./helpers/test-orders";
import { createTestProduct } from "./helpers/test-product";
import { asNewVisitor } from "./helpers/visitor";

/*
 * P7.4 transactional email with the TEST/MOCK provider (the e2e server has no Resend key):
 * everything lands in the local test inbox (Mailpit) with a [TEST/MOCK] subject. Nothing here
 * reaches a real mailbox.
 */
const admin = testAdmin();
test.beforeEach(async ({ page }) => {
  test.skip(!admin || !(await mailpitAvailable()), "Email needs the local Supabase stack and its test inbox");
  await asNewVisitor(page);
});

/** Path and query of a link from an email, opened against the test server. */
const local = (link: string) => {
  const u = new URL(link);
  return `${u.pathname}${u.search}`;
};

test("a paid order is confirmed by email, and staff see it on the order", async ({ page, browser }) => {
  const product = await createTestProduct(admin!, { price: 149900, stock: { M: 2 } });
  const email = uniqueEmail("e2e-mail-order");
  try {
    const order = await placePaidOrder(page, admin!, product.slug, email);
    const mail = await messageFor(email, `Order ${order.order_number} confirmed`);
    expect(mail.Subject).toBe(`[TEST/MOCK] Order ${order.order_number} confirmed`);
    expect(mail.Text).toContain("E2E Test Product");
    expect(mail.Text).toContain("Total: ₹1,499");
    expect(mail.Text).toContain("Bengaluru, Karnataka");
    // A guest gets the tracking lookup; it works with the order number and email.
    const track = linksIn(mail.HTML).find((l) => l.endsWith("/track"));
    expect(track).toBeTruthy();
    await page.goto(local(track!));
    await expect(page.getByRole("heading", { name: "Track your order" })).toBeVisible();

    const context = await browser.newContext();
    const staff = await context.newPage();
    try {
      await signInAsStaff(staff, admin!, "staff", `/admin/orders/${order.id}`);
      const emails = staff.getByRole("region", { name: "Emails to the customer" });
      await expect(emails).toContainText(/Order confirmed · sent/);
      await expect(emails.getByText("TEST/MOCK")).toBeVisible();
    } finally {
      await context.close();
    }
  } finally {
    await deleteTestOrders(admin!, email);
  }
});

test("newsletter: double opt-in by email, then unsubscribe", async ({ page }) => {
  await admin!.from("rate_limits").delete().like("key", "newsletter:%");
  const email = uniqueEmail("e2e-mail-news");
  try {
    await page.goto("/");
    const form = page.locator("form").filter({ hasText: "Email address" });
    await form.getByLabel("Email address").fill(email);
    await form.getByRole("button", { name: "Subscribe" }).click();
    await expect(form.getByRole("status")).toHaveText("Almost done: check your inbox for a link to confirm your sign-up.");

    const mail = await messageFor(email, "Confirm your Indiekraft newsletter sign-up");
    const links = linksIn(mail.HTML);
    const confirm = links.find((l) => l.includes("/newsletter/confirm?token="))!;
    const unsubscribe = links.find((l) => l.includes("/newsletter/unsubscribe?token="))!;
    expect(confirm && unsubscribe).toBeTruthy();

    // Opening the link alone changes nothing (mail scanners open links); the button does.
    await page.goto(local(confirm));
    await expect(page.getByRole("heading", { name: "Confirm your sign-up" })).toBeVisible();
    let { data: sub } = await admin!.from("newsletter_subscribers").select("confirmed_at, unsubscribed_at").eq("email", email).single();
    expect(sub!.confirmed_at).toBeNull();
    await page.getByRole("button", { name: "Confirm my sign-up" }).click();
    await expect(page.getByRole("status")).toHaveText("You're subscribed. Thank you.");
    ({ data: sub } = await admin!.from("newsletter_subscribers").select("confirmed_at, unsubscribed_at").eq("email", email).single());
    expect(sub!.confirmed_at).not.toBeNull();

    // One-click unsubscribe refuses a made-up token.
    expect((await page.request.post("/api/newsletter/unsubscribe?token=" + "x".repeat(43))).status()).toBe(400);

    await page.goto(local(unsubscribe));
    await page.getByRole("button", { name: "Unsubscribe" }).click();
    await expect(page.getByRole("status")).toHaveText("You're unsubscribed. You won't get our newsletter any more.");
    ({ data: sub } = await admin!.from("newsletter_subscribers").select("confirmed_at, unsubscribed_at").eq("email", email).single());
    expect(sub!.unsubscribed_at).not.toBeNull();

    // A broken link says so.
    await page.goto("/newsletter/confirm?token=nope");
    await page.getByRole("button", { name: "Confirm my sign-up" }).click();
    await expect(page.getByRole("status")).toContainText("This link isn't valid.");
  } finally {
    await admin!.from("newsletter_subscribers").delete().eq("email", email);
  }
});

test("support: the customer gets a receipt and the team's reply by email", async ({ page }) => {
  const email = uniqueEmail("e2e-mail-ticket");
  const { data: ticket, error } = await admin!
    .from("support_tickets")
    .insert({ email, category: "other", subject: "Fabric question", description: "Is the shirt pure linen?" })
    .select("id, ticket_number")
    .single();
  if (error) throw error;
  try {
    await admin!.from("support_messages").insert({ ticket_id: ticket.id, author: "customer", body: "Is the shirt pure linen?" });
    await signInAsStaff(page, admin!, "staff", `/admin/support/${ticket.id}`);
    await expect(page.getByText("TEST/MOCK email: your reply goes to the local test inbox, not to the customer.")).toBeVisible();
    await page.getByRole("textbox", { name: "Message to the customer" }).fill("Yes, 100% linen. <b>Pre-washed</b>.");
    await page.getByRole("button", { name: "Add reply" }).click();
    await expect(page.getByText("Reply added to the request.")).toBeVisible();

    const receipt = await messageFor(email, `We've received your request (${ticket.ticket_number})`);
    expect(receipt.Text).toContain('"Fabric question"');
    const reply = await messageFor(email, `Re: Fabric question (${ticket.ticket_number})`);
    expect(reply.Text).toContain("Yes, 100% linen. <b>Pre-washed</b>.");
    expect(reply.HTML).toContain("&lt;b&gt;Pre-washed&lt;/b&gt;");
    expect(reply.Text).toContain("To answer, reply to this email.");
    expect(reply.Text).toContain("write to info.indiekraft@gmail.com");
  } finally {
    await admin!.from("email_outbox").delete().in("ref_id", [ticket.id]);
    await admin!.from("support_tickets").delete().eq("id", ticket.id);
  }
});
