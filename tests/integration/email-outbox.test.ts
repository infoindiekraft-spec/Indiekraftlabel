// @vitest-environment node
import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { EmailProvider, OutgoingEmail } from "@/services/email/types";
import type { Database } from "@/types/database";

vi.mock("server-only", () => ({}));

/*
 * Transactional email against the local database: the database queues, the sender sends once,
 * retries what can be retried, skips what no longer makes sense, and newsletter links work.
 * A recording provider stands in for Resend; emails to other addresses (left by other test
 * runs) are accepted and ignored.
 */
if (!process.env.NEXT_PUBLIC_SUPABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const local = !!url && !!process.env.SUPABASE_SERVICE_ROLE_KEY && ["127.0.0.1", "localhost"].includes(new URL(url).hostname);
const db = local ? createClient<Database>(url!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } }) : null;

const key = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const mine = (tag: string) => `it-mail-${tag}-${key}@example.com`;

type Outbox = typeof import("@/features/email/outbox");
type Repo = typeof import("@/database/email");
type Tokens = typeof import("@/features/email/tokens");
type Errors = typeof import("@/services/email/types");
let outbox: Outbox;
let repo: Repo;
let tokens: Tokens;
let errors: Errors;

/** Records emails to this run's addresses; fails for addresses listed in `failFor`. */
function recorder(failFor: Record<string, "unavailable" | "rejected" | "auth"> = {}) {
  const sent: OutgoingEmail[] = [];
  const provider: EmailProvider = {
    name: "resend",
    isMock: false,
    async send(e) {
      const reason = failFor[e.to];
      if (reason) throw new errors.EmailError(reason, "test failure");
      if (e.to.includes(key)) sent.push(e);
      return { id: `test-${sent.length}-${Math.random().toString(36).slice(2, 6)}` };
    },
  };
  return { provider: () => provider, sent };
}

const deps = (p: ReturnType<typeof recorder>) => ({ provider: p.provider, siteUrl: "https://shop.example", supportEmail: "help@example.com" });

async function drainAll(p: ReturnType<typeof recorder>) {
  for (let i = 0; i < 10; i++) {
    const run = await outbox.drainOutbox(50, deps(p));
    if (run.sent + run.retry + run.failed + run.skipped === 0) break;
  }
}

async function paidOrder(emailAddress: string, userId: string | null = null) {
  const { data, error } = await db!
    .from("orders")
    .insert({
      email: emailAddress,
      user_id: userId,
      phone: "+919812345678",
      shipping_address: { name: "Mail Tester", phone: "+919812345678", line1: "1 MG Road", city: "Pune", state: "Maharashtra", pincode: "411001" },
      subtotal_paise: 199800,
      total_paise: 199800,
      tax_paise: 9514,
      tax_inclusive: true,
      gst_rate_bp: 500,
    })
    .select("id, order_number")
    .single();
  if (error) throw error;
  const { error: itemError } = await db!.from("order_items").insert({
    order_id: data.id,
    product_name: "Test Shirt",
    sku: `MAIL-${key}`,
    size: "M",
    colour: "Black",
    unit_price_paise: 99900,
    quantity: 2,
    line_total_paise: 199800,
  });
  if (itemError) throw itemError;
  const { error: statusError } = await db!.from("orders").update({ status: "confirmed", payment_status: "captured" }).eq("id", data.id);
  if (statusError) throw statusError;
  return data;
}

async function row(kind: string, refId: string) {
  return (await db!.from("email_outbox").select("*").eq("kind", kind).eq("ref_id", refId).single()).data!;
}

describe.skipIf(!local)("transactional email (database)", () => {
  beforeAll(async () => {
    outbox = await import("@/features/email/outbox");
    repo = await import("@/database/email");
    tokens = await import("@/features/email/tokens");
    errors = await import("@/services/email/types");
  });

  afterAll(async () => {
    const { data: orders } = await db!.from("orders").select("id").like("email", `it-mail-%-${key}@example.com`);
    const { data: tickets } = await db!.from("support_tickets").select("id").like("email", `it-mail-%-${key}@example.com`);
    const ids = [...(orders ?? []), ...(tickets ?? [])].map((r) => r.id);
    if (ids.length) await db!.from("email_outbox").delete().in("ref_id", ids);
    await db!.from("email_outbox").delete().like("recipient", `it-mail-%-${key}@example.com`);
    await db!.from("orders").delete().like("email", `it-mail-%-${key}@example.com`);
    await db!.from("support_tickets").delete().like("email", `it-mail-%-${key}@example.com`);
    await db!.from("newsletter_subscribers").delete().like("email", `it-mail-%-${key}@example.com`);
  });

  it("sends the order confirmation once, to the order's email, with a link guests can use", async () => {
    const to = mine("order");
    const o = await paidOrder(to);
    const p = recorder();
    await drainAll(p);
    const mail = p.sent.filter((e) => e.to === to);
    expect(mail).toHaveLength(1);
    expect(mail[0].subject).toBe(`Order ${o.order_number} confirmed`);
    expect(mail[0].text).toContain("Test Shirt (Size M, Black) × 2: ₹1,998");
    expect(mail[0].text).toContain("Track your order: https://shop.example/track");
    expect(mail[0].replyTo).toBe("help@example.com");
    expect(mail[0].idempotencyKey).toMatch(/^ik-email-[0-9a-f-]{36}-\d+$/);
    expect(await row("order_confirmed", o.id)).toMatchObject({ status: "sent", is_mock: false, attempts: 1 });

    await drainAll(p);
    expect(p.sent.filter((e) => e.to === to)).toHaveLength(1);
  });

  it("retries when the provider is down and stops on a refused email", async () => {
    const down = mine("down");
    const bad = mine("bad");
    const a = await paidOrder(down);
    const b = await paidOrder(bad);
    await outbox.drainOutbox(50, deps(recorder({ [down]: "unavailable", [bad]: "rejected" })));
    const retry = await row("order_confirmed", a.id);
    expect(retry.status).toBe("queued");
    expect(retry.last_error).toBe("unavailable");
    expect(Date.parse(retry.next_attempt_at)).toBeGreaterThan(Date.now());
    expect(await row("order_confirmed", b.id)).toMatchObject({ status: "failed", last_error: "rejected" });
  });

  it("puts the batch back when the API key is refused", async () => {
    const first = mine("auth1");
    const second = mine("auth2");
    const a = await paidOrder(first);
    const b = await paidOrder(second);
    await outbox.drainOutbox(50, deps(recorder({ [first]: "auth", [second]: "auth" })));
    const rows = [await row("order_confirmed", a.id), await row("order_confirmed", b.id)];
    expect(rows.every((r) => r.status === "queued")).toBe(true);
    expect(rows.map((r) => r.last_error).sort()).toEqual(["auth", "not attempted: auth"]);
  });

  it("skips an order email when the order was cancelled before it went out", async () => {
    const to = mine("cancel");
    const o = await paidOrder(to);
    await db!.from("orders").update({ status: "cancelled", cancellation_reason: "test" }).eq("id", o.id);
    const p = recorder();
    await drainAll(p);
    expect(p.sent.filter((e) => e.to === to)).toEqual([]);
    expect(await row("order_confirmed", o.id)).toMatchObject({ status: "skipped", last_error: "order cancelled" });
  });

  it("emails a ticket receipt and each staff reply", async () => {
    const to = mine("ticket");
    const { data: t, error } = await db!
      .from("support_tickets")
      .insert({ email: to, category: "other", subject: "Sizing", description: "Which size?" })
      .select("id, ticket_number")
      .single();
    if (error) throw error;
    await db!.from("support_messages").insert([
      { ticket_id: t.id, author: "customer", body: "Which size?" },
      { ticket_id: t.id, author: "agent", body: "Go one size up." },
    ]);
    const p = recorder();
    await drainAll(p);
    const mail = p.sent.filter((e) => e.to === to);
    expect(mail.map((m) => m.subject).sort()).toEqual([`Re: Sizing (${t.ticket_number})`, `We've received your request (${t.ticket_number})`]);
    expect(mail.find((m) => m.subject.startsWith("Re:"))!.text).toContain("Go one size up.");
  });

  it("newsletter: confirm link confirms, unsubscribe link unsubscribes, only hashes are stored", async () => {
    const to = mine("news");
    expect(await repo.newsletterSignup(to, "test")).toBe("queued");
    const p = recorder();
    await drainAll(p);
    const mail = p.sent.find((e) => e.to === to)!;
    expect(mail.subject).toBe("Confirm your Indiekraft newsletter sign-up");
    const confirmToken = /newsletter\/confirm\?token=([A-Za-z0-9_-]{43})/.exec(mail.text)![1];
    const unsubToken = /newsletter\/unsubscribe\?token=([A-Za-z0-9_-]{43})/.exec(mail.text)![1];
    expect(mail.headers?.["List-Unsubscribe"]).toBe(`<https://shop.example/api/newsletter/unsubscribe?token=${unsubToken}>`);

    const { data: sub } = await db!.from("newsletter_subscribers").select("*").eq("email", to).single();
    expect(sub!.confirm_token_hash).toBe(tokens.hashLinkToken(confirmToken));
    expect(JSON.stringify(sub)).not.toContain(confirmToken);

    expect(await repo.confirmNewsletter(tokens.hashLinkToken(confirmToken))).toBe("confirmed");
    expect(await repo.newsletterSignup(to, "test")).toBe("subscribed");
    expect(await repo.unsubscribeNewsletter(tokens.hashLinkToken(unsubToken))).toBe("unsubscribed");
    const { data: after } = await db!.from("newsletter_subscribers").select("confirmed_at, unsubscribed_at").eq("email", to).single();
    expect(after!.unsubscribed_at).not.toBeNull();
  });
});
