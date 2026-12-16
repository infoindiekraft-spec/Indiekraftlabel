import "server-only";
import { z } from "zod";
import { getContent } from "@/database/content";
import { getReturnWindowDays } from "@/database/settings";
import {
  createTicket,
  getSupportOrder,
  isVerified,
  listUserOrders,
  recordVerification,
  verifyOrderContact,
  type SupportOrder,
} from "@/database/support";
import { defineTool, ToolError, type AiTool } from "@/features/ai/tools";
import { PAGE_BLOCKS, type PageKey } from "@/features/content/schema";
import { siteConfig } from "@/features/content/site-content";
import { allow } from "@/lib/rate-limit";
import { formatINR } from "@/lib/money";
import { ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL, RETURN_STATUS_LABEL, SHIPMENT_STATUS_LABEL } from "@/lib/order-status";
import { deliveredAt, returnDeadline, returnedQuantities, returnWindowOpen } from "@/lib/returns";
import type { HelpCard } from "./types";
import { sendQueuedEmailsSoon } from "@/features/email/outbox";

/*
 * The Help assistant's tools. Who the customer is comes only from the server: the signed-in
 * account, the order cookie of the browser that placed an order, or a proof (order number plus
 * the email or phone on it) made earlier in this same conversation. Order numbers alone give
 * nothing, and a wrong or someone else's order gets the same answer as a missing one.
 * Nothing here cancels, refunds or changes an order; it can open a support ticket.
 */

export type SupportCtx = {
  userId: string | null;
  userEmail: string | null;
  conversationId: string;
  /** Rate-limit key of the person (signed-in id or hashed network address). */
  limitKey: string;
  /** Whether this browser placed the order (its order cookie). */
  browserOwns(order: { orderNumber: string; userId: string | null; accessTokenHash: string | null }): Promise<boolean>;
};
type Tool = AiTool<SupportCtx, HelpCard>;

const orderNumber = z
  .string()
  .trim()
  .transform((s) => s.toUpperCase())
  .pipe(z.string().regex(/^IK-\d{4}-\d{6}$/, "an order number like IK-2026-000123"));

const NOT_FOUND =
  "No order with that number is available to this customer. If it is theirs, ask for the email address or phone number used on the order and call verify_order, or ask them to sign in.";
const VERIFY_LIMIT = 5;

const date = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

async function accessibleOrder(ctx: SupportCtx, number: string): Promise<SupportOrder> {
  const order = await getSupportOrder(number);
  if (!order) throw new ToolError(NOT_FOUND);
  if (ctx.userId && order.user_id === ctx.userId) return order;
  if (await ctx.browserOwns({ orderNumber: order.order_number, userId: order.user_id, accessTokenHash: order.access_token_hash })) return order;
  if (await isVerified(ctx.conversationId, order.id)) return order;
  throw new ToolError(NOT_FOUND);
}

function orderCard(ctx: SupportCtx, o: SupportOrder): HelpCard {
  const shipment = o.shipments.at(-1);
  return {
    kind: "order",
    orderNumber: o.order_number,
    status: ORDER_STATUS_LABEL[o.status],
    placedAt: o.created_at,
    total: o.total_paise,
    href: ctx.userId && o.user_id === ctx.userId ? `/account/orders/${o.order_number}` : null,
    trackingUrl: shipment?.tracking_url ?? null,
    testMock: o.shipments.some((s) => s.is_mock) || o.refunds.some((r) => r.is_mock),
  };
}

const listMyOrders = defineTool({
  name: "list_my_orders",
  description: "The signed-in customer's recent orders (number, date, status, total). Fails for guests.",
  input: z.object({}),
  async run(_input, ctx: SupportCtx) {
    if (!ctx.userId) throw new ToolError("The customer is not signed in. Ask for their order number and the email or phone used on it, or ask them to sign in.");
    const orders = await listUserOrders(ctx.userId);
    return {
      forModel: {
        orders: orders.map((o) => ({
          order_number: o.order_number,
          placed: date(o.created_at),
          status: ORDER_STATUS_LABEL[o.status],
          payment: PAYMENT_STATUS_LABEL[o.payment_status],
          total: formatINR(o.total_paise),
          items: o.order_items.reduce((n, i) => n + i.quantity, 0),
        })),
      },
    };
  },
});

const verifyOrder = defineTool({
  name: "verify_order",
  description:
    "Check that a guest owns an order: the order number plus the email address or phone number used on it, exactly as the customer gave them. Needed before order details can be shown to someone who is not signed in as the owner.",
  input: z.object({ order_number: orderNumber, email_or_phone: z.string().trim().min(5).max(120) }),
  async run(input, ctx: SupportCtx) {
    // Limit guesses per person, counted whether or not they match.
    if (!(await allow("ai:verify", ctx.limitKey, VERIFY_LIMIT, 3600))) {
      throw new ToolError("Too many attempts to check order details. Ask the customer to try again in an hour, sign in, or contact the store.");
    }
    const orderId = await verifyOrderContact(input.order_number, input.email_or_phone);
    if (!orderId) {
      throw new ToolError("Those details don't match an order. Ask the customer to check the order number (from the confirmation email) and use the same email or phone as at checkout.");
    }
    await recordVerification(ctx.conversationId, orderId);
    return { forModel: { verified: true, order_number: input.order_number, next: "call get_order_status" } };
  },
});

const orderStatus = defineTool({
  name: "get_order_status",
  description:
    "Status, items, payment, delivery tracking, returns and refunds of one order the customer may see (owner signed in, placed in this browser, or verified in this chat).",
  input: z.object({ order_number: orderNumber }),
  async run({ order_number }, ctx: SupportCtx) {
    const o = await accessibleOrder(ctx, order_number);
    const items = new Map(o.order_items.map((i) => [i.id, i]));
    const address = o.shipping_address as { city?: string; pincode?: string } | null;
    return {
      forModel: {
        order_number: o.order_number,
        placed: date(o.created_at),
        status: ORDER_STATUS_LABEL[o.status],
        payment: PAYMENT_STATUS_LABEL[o.payment_status],
        ...(o.cancellation_reason ? { cancellation_reason: o.cancellation_reason } : {}),
        items: o.order_items.map((i) => ({ name: i.product_name, size: i.size, colour: i.colour, quantity: i.quantity, total: formatINR(i.line_total_paise) })),
        totals: {
          subtotal: formatINR(o.subtotal_paise),
          ...(o.discount_paise ? { discount: formatINR(o.discount_paise) } : {}),
          shipping: formatINR(o.shipping_paise),
          tax: formatINR(o.tax_paise),
          total: formatINR(o.total_paise),
        },
        ...(address?.city ? { delivering_to: `${address.city} ${address.pincode ?? ""}`.trim() } : {}),
        history: [...o.order_status_history]
          .sort((a, b) => a.created_at.localeCompare(b.created_at))
          .map((h) => ({ status: ORDER_STATUS_LABEL[h.to_status], on: date(h.created_at) })),
        shipments: o.shipments.map((s) => ({
          courier: s.courier,
          tracking_number: s.awb,
          status: SHIPMENT_STATUS_LABEL[s.status],
          tracking_link: s.tracking_url,
          ...(s.estimated_delivery ? { estimated_delivery: date(s.estimated_delivery) } : {}),
          ...(s.is_mock ? { test_mock: "test tracking, not a real shipment" } : {}),
        })),
        returns: o.returns.map((r) => ({ item: items.get(r.order_item_id)?.product_name ?? "item", quantity: r.quantity, status: RETURN_STATUS_LABEL[r.status], requested: date(r.created_at) })),
        refunds: o.refunds.map((r) => ({
          amount: formatINR(r.amount_paise),
          status: r.status,
          ...(r.processed_at ? { processed: date(r.processed_at) } : {}),
          ...(r.is_mock ? { test_mock: "test refund, no money moved" } : {}),
        })),
      },
      ui: [orderCard(ctx, o)],
    };
  },
});

const returnEligibility = defineTool({
  name: "check_return_eligibility",
  description: "Whether items of an order can still be returned online under the store's current return window, and how to ask.",
  input: z.object({ order_number: orderNumber }),
  async run({ order_number }, ctx: SupportCtx) {
    const o = await accessibleOrder(ctx, order_number);
    const windowDays = await getReturnWindowDays();
    const delivered = deliveredAt(o.order_status_history);
    const deadline = returnDeadline(delivered, windowDays);
    const taken = returnedQuantities(o.returns);
    const owner = !!ctx.userId && o.user_id === ctx.userId;
    const status = o.status;
    let eligible = false;
    let reason: string;
    if (windowDays === null) reason = "The store has not opened online returns yet. The customer should contact the store or open a ticket.";
    else if (!["delivered", "return_requested"].includes(status)) reason = `Returns open after delivery. This order is "${ORDER_STATUS_LABEL[status]}".`;
    else if (!returnWindowOpen(deadline)) reason = `The ${windowDays}-day return window ended${deadline ? ` on ${date(deadline.toISOString())}` : ""}.`;
    else {
      eligible = true;
      reason = `Within the ${windowDays}-day window, until ${date(deadline!.toISOString())}.`;
    }
    return {
      forModel: {
        order_number: o.order_number,
        eligible,
        reason,
        return_window_days: windowDays,
        ...(delivered ? { delivered: date(delivered) } : {}),
        items: o.order_items.map((i) => ({ name: i.product_name, size: i.size, returnable_quantity: Math.max(0, i.quantity - (taken.get(i.id) ?? 0)) })),
        how_to_request: !eligible
          ? null
          : owner
            ? `The customer requests it on their order page: /account/orders/${o.order_number} (choose items and reason).`
            : "Online return requests need the account that placed the order. Otherwise open a support ticket with the items and reason.",
        policy_page: PAGE_BLOCKS.page_returns.path,
        note: "You cannot create returns or refunds; staff decide them.",
      },
      ui: [orderCard(ctx, o)],
    };
  },
});

const POLICY_TOPICS = { shipping: "page_shipping", returns: "page_returns", faq: "page_faq", privacy: "page_privacy", terms: "page_terms" } as const satisfies Record<string, PageKey>;

const policy = defineTool({
  name: "get_policy",
  description: "The store's current shipping, returns, FAQ, privacy or terms page text, to answer policy questions in the store's own words.",
  input: z.object({ topic: z.enum(["shipping", "returns", "faq", "privacy", "terms"]) }),
  async run({ topic }) {
    const key = POLICY_TOPICS[topic];
    const page = await getContent(key);
    const text = page.sections.map((s) => `${s.heading}\n${s.body.join("\n")}`).join("\n\n");
    return {
      forModel: {
        title: page.title,
        link: PAGE_BLOCKS[key].path,
        ...(page.reviewed ? {} : { draft: "DRAFT, not yet confirmed by the store: say details are still being finalised and anything marked [To be confirmed] is not decided." }),
        intro: page.intro,
        text: text.slice(0, 6000),
      },
    };
  },
});

const contact = defineTool({
  name: "get_contact_options",
  description: "How to reach the store's team (email, WhatsApp, contact page), for escalation.",
  input: z.object({}),
  async run() {
    const { supportEmail, supportWhatsapp } = siteConfig;
    return {
      forModel: {
        email: supportEmail,
        whatsapp: supportWhatsapp,
        contact_page: "/contact",
        ...(supportEmail || supportWhatsapp ? {} : { note: "Contact details are not published yet; offer a support ticket instead." }),
      },
      ui: [{ kind: "contact", email: supportEmail, whatsapp: supportWhatsapp }],
    };
  },
});

const ticket = defineTool({
  name: "create_support_ticket",
  description:
    "Open a support ticket for the store's team when you cannot resolve something (cancellation or refund requests, damaged or wrong items, payment problems, anything needing a person). Only after the customer agrees. Summarise the problem in their words. Guests must give an email address for the reply unless the order was verified in this chat.",
  input: z.object({
    category: z.enum(["order", "payment", "delivery", "return", "exchange", "cancellation", "refund", "product", "other"]),
    subject: z.string().trim().min(3).max(200),
    description: z.string().trim().min(10).max(4000),
    order_number: orderNumber.optional(),
    contact_email: z.email().max(200).optional(),
  }),
  async run(input, ctx: SupportCtx) {
    if (!(await allow("ai:ticket", ctx.limitKey, 5, 86_400))) {
      throw new ToolError("This customer has opened the most tickets allowed today. Give them the contact options instead.");
    }
    // Link the order only if this customer may see it; otherwise leave it out (and don't say why).
    let order: SupportOrder | null = null;
    if (input.order_number) order = await accessibleOrder(ctx, input.order_number).catch(() => null);
    const email = ctx.userEmail ?? input.contact_email ?? order?.email ?? null;
    if (!email) throw new ToolError("Ask the customer for an email address where the team can reply, then try again.");
    const created = await createTicket({
      userId: ctx.userId,
      orderId: order?.id ?? null,
      email,
      category: input.category,
      subject: input.subject,
      description: input.description,
      createdVia: "assistant",
      conversationId: ctx.conversationId,
    });
    sendQueuedEmailsSoon();
    return {
      forModel: {
        created: true,
        ticket_number: created.ticketNumber,
        reply_to: maskEmail(email),
        linked_order: order?.order_number ?? null,
        next: ctx.userId
          ? "The team replies by email. Tell the customer the ticket number; they can follow it under Account > Support."
          : "The team replies by email. Tell the customer the ticket number.",
      },
      ui: [{ kind: "ticket", ticketNumber: created.ticketNumber, category: input.category, href: ctx.userId ? `/account/support/${created.ticketNumber}` : null }],
    };
  },
});

/** a***@example.com: enough for the customer to recognise, without revealing an order's email. */
export function maskEmail(email: string): string {
  const [name, domain] = email.split("@");
  return `${name.slice(0, 1)}***@${domain}`;
}

export const SUPPORT_TOOLS: Tool[] = [listMyOrders, verifyOrder, orderStatus, returnEligibility, policy, contact, ticket] as Tool[];
