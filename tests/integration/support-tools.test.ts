// @vitest-environment node
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Database } from "@/types/database";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheTag: () => {}, cacheLife: () => {} }));

/*
 * The Help assistant's tools against the local database, with a delivered test order inserted
 * directly: who may see an order (owner, the browser that placed it, a proof in this chat),
 * the identical answer for anyone else, the guess limit, return eligibility under the store's
 * window, and tickets that link the chat. Nothing here can cancel or refund.
 */
if (!process.env.NEXT_PUBLIC_SUPABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const local = !!url && !!process.env.SUPABASE_SERVICE_ROLE_KEY && ["127.0.0.1", "localhost"].includes(new URL(url).hostname);
const db = local ? createClient<Database>(url!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } }) : null;

const key = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const email = `e2e-help-${key}@example.com`;
let orderId = "";
let orderNumber = "";
let ownerId = "";
let otherId = "";
let savedWindow: number | null = null;
const conversations: string[] = [];

type Ctx = import("@/features/support/tools").SupportCtx;
type Tools = typeof import("@/features/support/tools").SUPPORT_TOOLS;
let tools: Tools;

async function conversation() {
  const { data, error } = await db!.from("ai_conversations").insert({ session_key: randomBytes(32).toString("hex"), kind: "support" }).select("id").single();
  if (error) throw error;
  conversations.push(data.id);
  return data.id;
}
function ctx(over: Partial<Ctx> & { conversationId: string }): Ctx {
  return { userId: null, userEmail: null, limitKey: `test:${key}:${Math.random()}`, browserOwns: async () => false, ...over };
}
async function run(name: string, input: unknown, c: Ctx) {
  const t = tools.find((x) => x.name === name)!;
  const parsed = t.input.safeParse(input);
  if (!parsed.success) throw new Error(`invalid: ${parsed.error.issues[0].message}`);
  return t.run(parsed.data as never, c);
}
const NOT_FOUND = /No order with that number is available to this customer/;

describe.skipIf(!local)("support tools (database)", () => {
  beforeAll(async () => {
    ({ SUPPORT_TOOLS: tools } = await import("@/features/support/tools"));
    for (const who of ["owner", "other"]) {
      const { data, error } = await db!.auth.admin.createUser({ email: `e2e-help-${who}-${key}@example.com`, email_confirm: true });
      if (error) throw error;
      if (who === "owner") ownerId = data.user.id;
      else otherId = data.user.id;
    }
    const { data: o, error } = await db!
      .from("orders")
      .insert({
        user_id: ownerId,
        email,
        phone: "+919812345678",
        status: "delivered",
        payment_status: "captured",
        shipping_address: { name: "Help Tester", city: "Pune", pincode: "411001" },
        subtotal_paise: 199800,
        total_paise: 199800,
        tax_inclusive: true,
        gst_rate_bp: 500,
      })
      .select("id, order_number")
      .single();
    if (error) throw error;
    orderId = o.id;
    orderNumber = o.order_number;
    const { error: ie } = await db!.from("order_items").insert({
      order_id: orderId,
      product_name: "Help Test Kurta",
      sku: `E2E-HELP-${key}`,
      size: "M",
      colour: "Indigo",
      unit_price_paise: 99900,
      quantity: 2,
      line_total_paise: 199800,
    });
    if (ie) throw ie;
    const { data: s, error: se } = await db!.from("store_settings").select("return_window_days").single();
    if (se) throw se;
    savedWindow = s.return_window_days;
  });

  afterAll(async () => {
    if (!db) return;
    await db.from("store_settings").update({ return_window_days: savedWindow }).eq("id", true);
    await db.from("support_tickets").delete().like("email", `e2e-help-%${key}%`);
    await db.from("support_tickets").delete().eq("email", email);
    await db.from("orders").delete().eq("id", orderId);
    if (conversations.length) await db.from("ai_conversations").delete().in("id", conversations);
    for (const id of [ownerId, otherId]) if (id) await db.auth.admin.deleteUser(id);
    await db.from("rate_limits").delete().like("key", `%test:${key}%`);
  });

  it("shows the order to its signed-in owner, with a link to the order page", async () => {
    const r = await run("get_order_status", { order_number: orderNumber.toLowerCase() }, ctx({ conversationId: await conversation(), userId: ownerId }));
    const m = r.forModel as Record<string, unknown>;
    expect(m.order_number).toBe(orderNumber);
    expect(m.status).toBe("Delivered");
    expect(m.delivering_to).toBe("Pune 411001");
    expect(JSON.stringify(m)).not.toMatch(/e2e-help-|9812345678|user_id|access_token/);
    expect(r.ui?.[0]).toMatchObject({ kind: "order", orderNumber, href: `/account/orders/${orderNumber}` });
  });

  it("lists only the signed-in customer's own orders, and refuses guests", async () => {
    const mine = await run("list_my_orders", {}, ctx({ conversationId: await conversation(), userId: ownerId }));
    expect(JSON.stringify(mine.forModel)).toContain(orderNumber);
    const theirs = await run("list_my_orders", {}, ctx({ conversationId: await conversation(), userId: otherId }));
    expect(JSON.stringify(theirs.forModel)).not.toContain(orderNumber);
    await expect(run("list_my_orders", {}, ctx({ conversationId: await conversation() }))).rejects.toThrow(/not signed in/);
  });

  it("gives another customer, a guest and a missing order the same answer", async () => {
    const c = await conversation();
    await expect(run("get_order_status", { order_number: orderNumber }, ctx({ conversationId: c, userId: otherId }))).rejects.toThrow(NOT_FOUND);
    await expect(run("get_order_status", { order_number: orderNumber }, ctx({ conversationId: c }))).rejects.toThrow(NOT_FOUND);
    await expect(run("get_order_status", { order_number: "IK-1999-000001" }, ctx({ conversationId: c }))).rejects.toThrow(NOT_FOUND);
    await expect(run("check_return_eligibility", { order_number: orderNumber }, ctx({ conversationId: c }))).rejects.toThrow(NOT_FOUND);
  });

  it("lets the browser that placed the order see it, without an account link", async () => {
    const r = await run("get_order_status", { order_number: orderNumber }, ctx({ conversationId: await conversation(), browserOwns: async (o) => o.orderNumber === orderNumber }));
    expect(r.ui?.[0]).toMatchObject({ kind: "order", href: null });
  });

  it("verifies a guest by the email or phone on the order, for this chat only", async () => {
    const c = await conversation();
    const limitKey = `test:${key}:verify-ok`;
    await expect(run("verify_order", { order_number: orderNumber, email_or_phone: "wrong@example.com" }, ctx({ conversationId: c, limitKey }))).rejects.toThrow(/don't match/);
    const ok = await run("verify_order", { order_number: orderNumber, email_or_phone: email.toUpperCase() }, ctx({ conversationId: c, limitKey }));
    expect(ok.forModel).toMatchObject({ verified: true });
    const r = await run("get_order_status", { order_number: orderNumber }, ctx({ conversationId: c }));
    expect((r.forModel as { order_number: string }).order_number).toBe(orderNumber);
    // A different chat has proved nothing.
    await expect(run("get_order_status", { order_number: orderNumber }, ctx({ conversationId: await conversation() }))).rejects.toThrow(NOT_FOUND);
    // The phone works too, with the country code.
    const c2 = await conversation();
    await run("verify_order", { order_number: orderNumber, email_or_phone: "+91 98123 45678" }, ctx({ conversationId: c2, limitKey: `test:${key}:phone` }));
    await expect(run("get_order_status", { order_number: orderNumber }, ctx({ conversationId: c2 }))).resolves.toBeTruthy();
  });

  it("stops guessing after five attempts an hour, even with the right details", async () => {
    const c = await conversation();
    const limitKey = `test:${key}:guesser`;
    for (let i = 0; i < 5; i++) {
      await expect(run("verify_order", { order_number: orderNumber, email_or_phone: `guess${i}@example.com` }, ctx({ conversationId: c, limitKey }))).rejects.toThrow(/don't match/);
    }
    await expect(run("verify_order", { order_number: orderNumber, email_or_phone: email }, ctx({ conversationId: c, limitKey }))).rejects.toThrow(/Too many attempts/);
  });

  it("checks return eligibility against the store's window, and never creates a return", async () => {
    const c = ctx({ conversationId: await conversation(), userId: ownerId });
    await db!.from("store_settings").update({ return_window_days: null }).eq("id", true);
    let m = (await run("check_return_eligibility", { order_number: orderNumber }, c)).forModel as Record<string, unknown>;
    expect(m).toMatchObject({ eligible: false, return_window_days: null });
    expect(m.reason).toMatch(/not opened online returns/);

    await db!.from("store_settings").update({ return_window_days: 7 }).eq("id", true);
    m = (await run("check_return_eligibility", { order_number: orderNumber }, c)).forModel as Record<string, unknown>;
    expect(m).toMatchObject({ eligible: true, return_window_days: 7 });
    expect(m.how_to_request).toContain(`/account/orders/${orderNumber}`);
    expect(m.items).toEqual([{ name: "Help Test Kurta", size: "M", returnable_quantity: 2 }]);

    // Delivered long ago: the window has closed.
    await db!.from("order_status_history").update({ created_at: "2020-01-01T00:00:00Z" }).eq("order_id", orderId);
    m = (await run("check_return_eligibility", { order_number: orderNumber }, c)).forModel as Record<string, unknown>;
    expect(m).toMatchObject({ eligible: false });
    expect(m.reason).toMatch(/7-day return window ended/);
    const { count } = await db!.from("returns").select("id", { count: "exact", head: true }).eq("order_id", orderId);
    expect(count).toBe(0);
  });

  it("opens a ticket linked to the chat, and links the order only when the customer may see it", async () => {
    const c = await conversation();
    await expect(
      run("create_support_ticket", { category: "delivery", subject: "Parcel late", description: "My parcel has not arrived yet." }, ctx({ conversationId: c })),
    ).rejects.toThrow(/email address/);

    const stranger = await run(
      "create_support_ticket",
      { category: "cancellation", subject: "Cancel please", description: "Please cancel this order for me.", order_number: orderNumber, contact_email: `e2e-help-stranger-${key}@example.com` },
      ctx({ conversationId: c }),
    );
    expect(stranger.forModel).toMatchObject({ created: true, linked_order: null, reply_to: "e***@example.com" });
    expect(stranger.ui?.[0]).toMatchObject({ kind: "ticket", href: null });

    const owner = await run(
      "create_support_ticket",
      { category: "refund", subject: "Refund status", description: "When will my refund arrive?", order_number: orderNumber },
      ctx({ conversationId: c, userId: ownerId, userEmail: `e2e-help-owner-${key}@example.com` }),
    );
    const om = owner.forModel as { ticket_number: string; linked_order: string };
    expect(om.linked_order).toBe(orderNumber);
    expect(owner.ui?.[0]).toMatchObject({ kind: "ticket", href: `/account/support/${om.ticket_number}` });
    // It says only that a ticket exists: nothing was cancelled or refunded.
    expect(JSON.stringify(owner.forModel)).not.toMatch(/refunded|cancelled/i);
    const { data: t } = await db!.from("support_tickets").select("order_id, conversation_id, created_via, support_messages(author, body)").eq("ticket_number", om.ticket_number).single();
    expect(t).toMatchObject({ order_id: orderId, conversation_id: c, created_via: "assistant", support_messages: [{ author: "assistant", body: "When will my refund arrive?" }] });
    const { data: o } = await db!.from("orders").select("status").eq("id", orderId).single();
    expect(o?.status).toBe("delivered");
  });

  it("refuses malformed order numbers before touching the database", async () => {
    await expect(run("get_order_status", { order_number: "' or 1=1 --" }, ctx({ conversationId: await conversation() }))).rejects.toThrow(/invalid/);
  });
});
