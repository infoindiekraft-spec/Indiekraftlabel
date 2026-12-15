import "server-only";
import type { TicketCategory } from "@/features/support/format";
import { getAdminSupabase } from "@/lib/supabase/admin";

/*
 * Support data for the Help assistant and tickets. Service role: callers decide who may see
 * an order (features/support/access.ts) before anything from it is returned.
 */

const ORDER_FIELDS = `id, order_number, user_id, email, access_token_hash, status, payment_status, created_at, cancellation_reason,
  subtotal_paise, discount_paise, tax_paise, shipping_paise, total_paise, shipping_address,
  order_items (id, product_name, size, colour, quantity, line_total_paise),
  order_status_history (to_status, created_at),
  shipments (courier, awb, status, tracking_url, estimated_delivery, is_mock, shipped_at, delivered_at),
  returns (order_item_id, quantity, status, created_at),
  refunds (amount_paise, status, is_mock, created_at, processed_at)`;

export async function getSupportOrder(orderNumber: string) {
  const { data, error } = await getAdminSupabase().from("orders").select(ORDER_FIELDS).eq("order_number", orderNumber).maybeSingle();
  if (error) throw new Error(`support order: ${error.code}`);
  return data;
}
export type SupportOrder = NonNullable<Awaited<ReturnType<typeof getSupportOrder>>>;

export async function listUserOrders(userId: string, limit = 10) {
  const { data, error } = await getAdminSupabase()
    .from("orders")
    .select("order_number, status, payment_status, total_paise, created_at, order_items (quantity)")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`user orders: ${error.code}`);
  return data;
}

/** The order's id when the contact (email or phone) matches it, else null. Same answer for every mismatch. */
export async function verifyOrderContact(orderNumber: string, contact: string): Promise<string | null> {
  const { data, error } = await getAdminSupabase().rpc("verify_order_contact", { p_order_number: orderNumber, p_contact: contact });
  if (error) throw new Error(`verify order: ${error.code}`);
  return data;
}

export async function recordVerification(conversationId: string, orderId: string): Promise<void> {
  const { error } = await getAdminSupabase()
    .from("ai_order_verifications")
    .upsert({ conversation_id: conversationId, order_id: orderId, verified_at: new Date().toISOString() });
  if (error) throw new Error(`record verification: ${error.code}`);
}

/** Whether this conversation proved ownership of the order within the last day. */
export async function isVerified(conversationId: string, orderId: string): Promise<boolean> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count, error } = await getAdminSupabase()
    .from("ai_order_verifications")
    .select("order_id", { count: "exact", head: true })
    .eq("conversation_id", conversationId)
    .eq("order_id", orderId)
    .gte("verified_at", since);
  if (error) throw new Error(`verification check: ${error.code}`);
  return (count ?? 0) > 0;
}


export async function createTicket(input: {
  userId: string | null;
  orderId: string | null;
  email: string;
  category: TicketCategory;
  subject: string;
  description: string;
  createdVia: "form" | "assistant";
  conversationId?: string | null;
}): Promise<{ id: string; ticketNumber: string }> {
  const db = getAdminSupabase();
  const { data, error } = await db
    .from("support_tickets")
    .insert({
      user_id: input.userId,
      order_id: input.orderId,
      email: input.email,
      category: input.category,
      subject: input.subject,
      description: input.description,
      created_via: input.createdVia,
      conversation_id: input.conversationId ?? null,
    })
    .select("id, ticket_number")
    .single();
  if (error) throw new Error(`create ticket: ${error.code}`);
  const { error: me } = await db.from("support_messages").insert({
    ticket_id: data.id,
    author: input.createdVia === "assistant" ? "assistant" : "customer",
    author_id: input.createdVia === "assistant" ? null : input.userId,
    body: input.description,
  });
  if (me) throw new Error(`ticket message: ${me.code}`);
  return { id: data.id, ticketNumber: data.ticket_number };
}

/** The order's id when it belongs to this account. */
export async function ownedOrderId(userId: string, orderNumber: string): Promise<string | null> {
  const { data, error } = await getAdminSupabase().from("orders").select("id").eq("order_number", orderNumber).eq("user_id", userId).maybeSingle();
  if (error) throw new Error(`owned order: ${error.code}`);
  return data?.id ?? null;
}

export type CustomerReplyResult = "ok" | "not_found" | "closed" | "bad_body";

/** A signed-in customer's reply on their own ticket (checked again in the database). */
export async function customerReply(ticketId: string, userId: string, body: string): Promise<CustomerReplyResult> {
  const { data, error } = await getAdminSupabase().rpc("ticket_customer_reply", { p_ticket_id: ticketId, p_user_id: userId, p_body: body });
  if (error) throw new Error(`customer reply: ${error.code}`);
  return data as CustomerReplyResult;
}
