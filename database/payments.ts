import "server-only";
import { getAdminSupabase } from "@/lib/supabase/admin";

/*
 * Payment records and order payment state, written with the service role after the caller
 * has been authorised for the order (features/orders/access.ts).
 */

function db() {
  return getAdminSupabase();
}

function fail(context: string, error: { message: string; code?: string }): never {
  throw new Error(`payments ${context}: ${error.code ?? ""} ${error.message}`.trim());
}

export type PayableOrder = {
  id: string;
  orderNumber: string;
  userId: string | null;
  email: string;
  phone: string;
  status: string;
  total: number;
  reservationExpiresAt: string | null;
  accessTokenHash: string | null;
  recipientName: string | null;
};

export async function getOrderByNumberForPayment(orderNumber: string): Promise<PayableOrder | null> {
  const { data, error } = await db()
    .from("orders")
    .select("id, order_number, user_id, email, phone, status, total_paise, reservation_expires_at, access_token_hash, shipping_address")
    .eq("order_number", orderNumber)
    .maybeSingle();
  if (error) fail("order", error);
  if (!data) return null;
  const address = data.shipping_address as { name?: unknown } | null;
  return {
    id: data.id,
    orderNumber: data.order_number,
    userId: data.user_id,
    email: data.email,
    phone: data.phone,
    status: data.status,
    total: data.total_paise,
    reservationExpiresAt: data.reservation_expires_at,
    accessTokenHash: data.access_token_hash,
    recipientName: typeof address?.name === "string" ? address.name : null,
  };
}

export async function setOrderAccessTokenHash(orderId: string, hash: string): Promise<void> {
  const { error } = await db().from("orders").update({ access_token_hash: hash }).eq("id", orderId);
  if (error) fail("access token", error);
}

/** A provider order that can still take a payment for this amount (reused across retries). */
export async function findReusablePayment(orderId: string, provider: string, amount: number) {
  const { data, error } = await db()
    .from("payments")
    .select("id, provider_order_id")
    .eq("order_id", orderId)
    .eq("provider", provider)
    .eq("amount_paise", amount)
    .in("status", ["created", "failed"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) fail("find", error);
  return data;
}

export async function insertPayment(orderId: string, provider: string, providerOrderId: string, amount: number): Promise<void> {
  const { error } = await db()
    .from("payments")
    .insert({ order_id: orderId, provider, provider_order_id: providerOrderId, amount_paise: amount });
  if (error) fail("insert", error);
}

export async function getPaymentByProviderOrderId(providerOrderId: string) {
  const { data, error } = await db()
    .from("payments")
    .select("id, order_id, provider, amount_paise, status")
    .eq("provider_order_id", providerOrderId)
    .maybeSingle();
  if (error) fail("get", error);
  return data;
}

/** A failed payment can be retried: the order goes back to awaiting payment. */
export async function reopenForPayment(orderId: string): Promise<void> {
  const { error } = await db()
    .from("orders")
    .update({ status: "pending_payment", payment_status: "created" })
    .eq("id", orderId)
    .eq("status", "payment_failed");
  if (error) fail("reopen", error);
}

export async function releaseReservation(orderId: string, reason: string): Promise<void> {
  const { error } = await db().rpc("release_order_reservation", { p_order_id: orderId, p_reason: reason });
  if (error) fail("release", error);
}

export type ConfirmOutcome = "confirmed" | "already_confirmed" | "late_payment";

export async function confirmPayment(input: {
  providerOrderId: string;
  paymentId: string;
  amount: number;
  method?: string | null;
}): Promise<ConfirmOutcome> {
  const { data, error } = await db().rpc("confirm_order_payment", {
    p_provider_order_id: input.providerOrderId,
    p_provider_payment_id: input.paymentId,
    p_amount_paise: input.amount,
    ...(input.method ? { p_method: input.method } : {}),
  });
  if (error) fail("confirm", error);
  return data as ConfirmOutcome;
}

export async function recordPaymentFailure(input: {
  providerOrderId: string;
  paymentId: string | null;
  code: string;
  description: string;
}): Promise<void> {
  const { error } = await db().rpc("record_payment_failure", {
    p_provider_order_id: input.providerOrderId,
    p_provider_payment_id: input.paymentId as string,
    p_error_code: input.code,
    p_error_description: input.description,
  });
  if (error) fail("failure", error);
}
