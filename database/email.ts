import "server-only";
import { getAdminSupabase } from "@/lib/supabase/admin";

/*
 * The email outbox (P7.4). Rows are queued by database triggers; the sender claims a batch,
 * loads what each email is about, sends it and records the result. Service role only.
 */

function fail(context: string, error: { message: string; code?: string }): never {
  throw new Error(`email ${context}: ${error.code ?? ""} ${error.message}`.trim());
}

export type OutboxKind =
  | "order_confirmed"
  | "order_shipped"
  | "order_out_for_delivery"
  | "order_delivered"
  | "ticket_received"
  | "ticket_reply"
  | "newsletter_confirm";

export type OutboxItem = { id: string; kind: OutboxKind; ref_id: string; attempts: number; created_at: string };
export type FinishResult = "sent" | "retry" | "failed" | "skipped";

export async function claimEmails(limit: number): Promise<OutboxItem[]> {
  const { data, error } = await getAdminSupabase().rpc("claim_emails", { p_limit: limit });
  if (error) fail("claim", error);
  return (data ?? []).map((r) => ({ id: r.id, kind: r.kind as OutboxKind, ref_id: r.ref_id, attempts: r.attempts, created_at: r.created_at }));
}

export async function finishEmail(
  id: string,
  result: FinishResult,
  detail: { providerId?: string; isMock?: boolean; error?: string } = {},
): Promise<void> {
  const { error } = await getAdminSupabase().rpc("finish_email", {
    p_id: id,
    p_result: result,
    p_provider_id: detail.providerId ?? undefined,
    p_is_mock: detail.isMock ?? false,
    p_error: detail.error ?? undefined,
  });
  if (error) fail("finish", error);
}

export type OrderForEmail = {
  order_number: string;
  user_id: string | null;
  email: string;
  status: string;
  shipping_address: unknown;
  subtotal_paise: number;
  discount_paise: number;
  shipping_paise: number;
  tax_paise: number;
  total_paise: number;
  tax_inclusive: boolean;
  order_items: { product_name: string; size: string | null; colour: string | null; quantity: number; line_total_paise: number }[];
  shipments: {
    provider: string;
    courier: string | null;
    awb: string | null;
    tracking_url: string | null;
    estimated_delivery: string | null;
    is_mock: boolean;
    status: string;
    created_at: string;
  }[];
};

export async function orderForEmail(orderId: string): Promise<OrderForEmail | null> {
  const { data, error } = await getAdminSupabase()
    .from("orders")
    .select(
      "order_number, user_id, email, status, shipping_address, subtotal_paise, discount_paise, shipping_paise, tax_paise, total_paise, tax_inclusive, order_items (product_name, size, colour, quantity, line_total_paise), shipments (provider, courier, awb, tracking_url, estimated_delivery, is_mock, status, created_at)",
    )
    .eq("id", orderId)
    .maybeSingle();
  if (error) fail("order", error);
  return data as OrderForEmail | null;
}

export type TicketForEmail = { ticket_number: string; subject: string | null; user_id: string | null; email: string; status: string };

export async function ticketForEmail(ticketId: string): Promise<TicketForEmail | null> {
  const { data, error } = await getAdminSupabase()
    .from("support_tickets")
    .select("ticket_number, subject, user_id, email, status")
    .eq("id", ticketId)
    .maybeSingle();
  if (error) fail("ticket", error);
  return data;
}

export async function replyForEmail(messageId: string): Promise<{ body: string; ticket: TicketForEmail } | null> {
  const { data, error } = await getAdminSupabase()
    .from("support_messages")
    .select("body, author, support_tickets (ticket_number, subject, user_id, email, status)")
    .eq("id", messageId)
    .maybeSingle();
  if (error) fail("reply", error);
  if (!data || data.author !== "agent" || !data.support_tickets) return null;
  return { body: data.body, ticket: data.support_tickets };
}

export type SubscriberForEmail = { id: string; email: string; confirmed_at: string | null; unsubscribed_at: string | null };

export async function subscriberForEmail(id: string): Promise<SubscriberForEmail | null> {
  const { data, error } = await getAdminSupabase()
    .from("newsletter_subscribers")
    .select("id, email, confirmed_at, unsubscribed_at")
    .eq("id", id)
    .maybeSingle();
  if (error) fail("subscriber", error);
  return data;
}

/** Stores the hashes of fresh confirm and unsubscribe links (the links themselves go only in the email). */
export async function setNewsletterTokens(id: string, confirmHash: string, unsubscribeHash: string): Promise<void> {
  const { error } = await getAdminSupabase()
    .from("newsletter_subscribers")
    .update({ confirm_token_hash: confirmHash, unsubscribe_token_hash: unsubscribeHash, tokens_issued_at: new Date().toISOString() })
    .eq("id", id);
  if (error) fail("tokens", error);
}

export type SignupResult = "queued" | "recent" | "subscribed";

export async function newsletterSignup(email: string, source: string): Promise<SignupResult> {
  const { data, error } = await getAdminSupabase().rpc("newsletter_signup", { p_email: email, p_source: source });
  if (error) fail("signup", error);
  return data as SignupResult;
}

export type ConfirmResult = "confirmed" | "invalid" | "expired" | "unsubscribed";

export async function confirmNewsletter(tokenHash: string): Promise<ConfirmResult> {
  const { data, error } = await getAdminSupabase().rpc("newsletter_confirm", { p_token_hash: tokenHash });
  if (error) fail("confirm", error);
  return data as ConfirmResult;
}

export async function unsubscribeNewsletter(tokenHash: string): Promise<"unsubscribed" | "invalid"> {
  const { data, error } = await getAdminSupabase().rpc("newsletter_unsubscribe", { p_token_hash: tokenHash });
  if (error) fail("unsubscribe", error);
  return data as "unsubscribed" | "invalid";
}

export type OrderEmailRow = { kind: OutboxKind; status: string; is_mock: boolean; sent_at: string | null; created_at: string; last_error: string | null };

/** Emails about one order (admin order page). */
export async function emailsForOrder(orderId: string): Promise<OrderEmailRow[]> {
  const { data, error } = await getAdminSupabase()
    .from("email_outbox")
    .select("kind, status, is_mock, sent_at, created_at, last_error")
    .eq("ref_id", orderId)
    .order("created_at");
  if (error) fail("order emails", error);
  return (data ?? []).map((r) => ({ ...r, kind: r.kind as OutboxKind }));
}
