import "server-only";
import { after } from "next/server";
import * as repo from "@/database/email";
import { publicEnv } from "@/lib/env.public";
import { EmailError, getEmailProvider, replyToAddress, type EmailProvider } from "@/services/email";
import {
  newsletterConfirmEmail,
  orderEmail,
  ticketReceivedEmail,
  ticketReplyEmail,
  type EmailBody,
  type OrderEmailData,
} from "./templates";
import { newLinkToken } from "./tokens";

/*
 * Sends what the database queued in email_outbox. Runs after the response of any request that
 * may have queued something (sendQueuedEmailsSoon) and once a day from the cron backstop.
 * Each email is claimed before sending, so concurrent runs never pick the same one, and the
 * outbox id is the provider's idempotency key, so a retry after a timeout does not send twice.
 */

export type DrainDeps = {
  claim: typeof repo.claimEmails;
  finish: typeof repo.finishEmail;
  order: typeof repo.orderForEmail;
  ticket: typeof repo.ticketForEmail;
  reply: typeof repo.replyForEmail;
  subscriber: typeof repo.subscriberForEmail;
  setTokens: typeof repo.setNewsletterTokens;
  provider: () => EmailProvider | null;
  siteUrl: string;
  supportEmail: string | null;
};

const defaults = (): DrainDeps => ({
  claim: repo.claimEmails,
  finish: repo.finishEmail,
  order: repo.orderForEmail,
  ticket: repo.ticketForEmail,
  reply: repo.replyForEmail,
  subscriber: repo.subscriberForEmail,
  setTokens: repo.setNewsletterTokens,
  provider: getEmailProvider,
  siteUrl: publicEnv.siteUrl,
  supportEmail: replyToAddress() ?? null,
});

export type DrainSummary = { sent: number; retry: number; failed: number; skipped: number; provider: string | null };

/** A built email, or why it should not be sent at all. */
type Composed = { to: string; body: EmailBody } | { skip: string };

function url(siteUrl: string, path: string): string {
  return new URL(path, siteUrl).toString();
}

async function compose(item: repo.OutboxItem, deps: DrainDeps): Promise<Composed> {
  switch (item.kind) {
    case "order_confirmed":
    case "order_shipped":
    case "order_out_for_delivery":
    case "order_delivered": {
      const order = await deps.order(item.ref_id);
      if (!order) return { skip: "order not found" };
      if (order.status === "cancelled") return { skip: "order cancelled" };
      return { to: order.email, body: orderEmail(item.kind, orderEmailData(order, deps.siteUrl), deps.supportEmail) };
    }
    case "ticket_received": {
      const t = await deps.ticket(item.ref_id);
      if (!t) return { skip: "ticket not found" };
      return {
        to: t.email,
        body: ticketReceivedEmail({
          ticketNumber: t.ticket_number,
          subject: t.subject ?? "Your request",
          ticketUrl: t.user_id ? url(deps.siteUrl, `/account/support/${encodeURIComponent(t.ticket_number)}`) : null,
          supportEmail: deps.supportEmail,
        }),
      };
    }
    case "ticket_reply": {
      const r = await deps.reply(item.ref_id);
      if (!r) return { skip: "reply not found" };
      return {
        to: r.ticket.email,
        body: ticketReplyEmail({
          ticketNumber: r.ticket.ticket_number,
          subject: r.ticket.subject ?? "Your request",
          reply: r.body,
          ticketUrl: r.ticket.user_id ? url(deps.siteUrl, `/account/support/${encodeURIComponent(r.ticket.ticket_number)}`) : null,
          supportEmail: deps.supportEmail,
        }),
      };
    }
    case "newsletter_confirm": {
      const s = await deps.subscriber(item.ref_id);
      if (!s) return { skip: "subscriber not found" };
      if (s.confirmed_at && !s.unsubscribed_at) return { skip: "already confirmed" };
      if (s.unsubscribed_at) return { skip: "unsubscribed" };
      const confirm = newLinkToken();
      const unsubscribe = newLinkToken();
      await deps.setTokens(s.id, confirm.hash, unsubscribe.hash);
      return {
        to: s.email,
        body: newsletterConfirmEmail({
          confirmUrl: url(deps.siteUrl, `/newsletter/confirm?token=${confirm.token}`),
          unsubscribeUrl: url(deps.siteUrl, `/newsletter/unsubscribe?token=${unsubscribe.token}`),
          oneClickUrl: url(deps.siteUrl, `/api/newsletter/unsubscribe?token=${unsubscribe.token}`),
        }),
      };
    }
  }
}

export function orderEmailData(order: repo.OrderForEmail, siteUrl: string): OrderEmailData {
  const live = order.shipments
    .filter((s) => s.status !== "cancelled")
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const shipment = live.find((s) => s.provider !== "manual") ?? live[0] ?? null;
  const address = order.shipping_address && typeof order.shipping_address === "object" ? (order.shipping_address as OrderEmailData["address"]) : null;
  return {
    orderNumber: order.order_number,
    items: order.order_items.map((i) => ({ name: i.product_name, size: i.size, colour: i.colour, quantity: i.quantity, lineTotal: i.line_total_paise })),
    subtotal: order.subtotal_paise,
    discount: order.discount_paise,
    shipping: order.shipping_paise,
    tax: order.tax_paise,
    total: order.total_paise,
    taxInclusive: order.tax_inclusive,
    address,
    orderUrl: order.user_id
      ? url(siteUrl, `/account/orders/${encodeURIComponent(order.order_number)}`)
      : url(siteUrl, "/track"),
    orderLinkLabel: order.user_id ? "View your order" : "Track your order",
    shipment: shipment
      ? {
          courier: shipment.courier,
          awb: shipment.awb,
          trackingUrl: shipment.tracking_url,
          estimatedDelivery: shipment.estimated_delivery,
          isMock: shipment.is_mock,
        }
      : null,
  };
}

// A refused key or sender is a setup problem: keep trying (with growing gaps) so emails go out
// once it is fixed, until they expire.
const RETRYABLE = new Set(["rate_limited", "unavailable", "auth", "not_configured"]);

/** Sends up to `limit` due emails. With no provider configured nothing is claimed (emails wait). */
export async function drainOutbox(limit = 20, overrides: Partial<DrainDeps> = {}): Promise<DrainSummary> {
  const deps = { ...defaults(), ...overrides };
  const summary: DrainSummary = { sent: 0, retry: 0, failed: 0, skipped: 0, provider: null };
  const provider = deps.provider();
  if (!provider) return summary;
  summary.provider = provider.name;
  const items = await deps.claim(limit);
  for (const [index, item] of items.entries()) {
    let composed: Composed;
    try {
      composed = await compose(item, deps);
    } catch (e) {
      console.error(`[email] could not prepare ${item.kind} ${item.id}`, e instanceof Error ? e.message : e);
      await deps.finish(item.id, "retry", { error: "could not load the email's data" });
      summary.retry++;
      continue;
    }
    if ("skip" in composed) {
      await deps.finish(item.id, "skipped", { error: composed.skip });
      summary.skipped++;
      continue;
    }
    try {
      const sent = await provider.send({
        to: composed.to,
        ...composed.body,
        replyTo: deps.supportEmail ?? undefined,
        // Stable across retries of this email; a re-queued email (newsletter sign-up again) is new.
        idempotencyKey: `ik-email-${item.id}-${Date.parse(item.created_at)}`,
      });
      await deps.finish(item.id, "sent", { providerId: sent.id, isMock: provider.isMock });
      summary.sent++;
    } catch (e) {
      const reason = e instanceof EmailError ? e.reason : "unavailable";
      const result = RETRYABLE.has(reason) ? "retry" : "failed";
      console.error(`[email] ${item.kind} ${item.id} not sent: ${reason}`);
      await deps.finish(item.id, result, { error: reason });
      summary[result]++;
      // A refused key or sender will refuse every other email too: put the rest back and stop.
      if (reason === "auth" || reason === "not_configured") {
        for (const rest of items.slice(index + 1)) {
          await deps.finish(rest.id, "retry", { error: "not attempted: " + reason });
          summary.retry++;
        }
        break;
      }
    }
  }
  return summary;
}

/**
 * Sends anything queued by this request once the response has gone out. Safe to call from
 * any server action or route handler; outside a request (tests, scripts) it does nothing.
 */
export function sendQueuedEmailsSoon(): void {
  try {
    after(async () => {
      try {
        await drainOutbox();
      } catch (e) {
        console.error("[email] send after response failed", e instanceof Error ? e.message : e);
      }
    });
  } catch {
    // Not inside a request: the daily backstop will send it.
  }
}
