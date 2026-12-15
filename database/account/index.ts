import "server-only";
import { getServerSupabase } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

/*
 * Customer account data. Every query runs as the signed-in user (anon key + session),
 * so Row Level Security limits results to the customer's own rows.
 */

type Tables = Database["public"]["Tables"];
export type Profile = Pick<Tables["profiles"]["Row"], "full_name" | "phone" | "marketing_opt_in">;
export type Address = Tables["addresses"]["Row"];
export type AddressInput = Omit<Tables["addresses"]["Insert"], "id" | "user_id" | "created_at" | "updated_at">;
export type OrderSummary = Pick<
  Tables["orders"]["Row"],
  "id" | "order_number" | "status" | "payment_status" | "total_paise" | "created_at"
> & { item_count: number };

export const MAX_ADDRESSES = 20;

async function client() {
  const supabase = await getServerSupabase();
  if (!supabase) throw new Error("Supabase is not configured");
  return supabase;
}

function fail(context: string, error: { message: string; code?: string }): never {
  throw new Error(`${context}: ${error.code ?? ""} ${error.message}`.trim());
}

// Profile ------------------------------------------------------------------

export async function getProfile(userId: string): Promise<Profile | null> {
  const db = await client();
  const { data, error } = await db
    .from("profiles")
    .select("full_name, phone, marketing_opt_in")
    .eq("id", userId)
    .maybeSingle();
  if (error) fail("getProfile", error);
  return data;
}

export async function updateProfile(userId: string, values: Profile): Promise<void> {
  const db = await client();
  const { error } = await db.from("profiles").update(values).eq("id", userId);
  if (error) fail("updateProfile", error);
}

// Addresses ----------------------------------------------------------------

export async function listAddresses(userId: string): Promise<Address[]> {
  const db = await client();
  const { data, error } = await db
    .from("addresses")
    .select("*")
    .eq("user_id", userId)
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: true });
  if (error) fail("listAddresses", error);
  return data;
}

export async function getAddress(userId: string, id: string): Promise<Address | null> {
  const db = await client();
  const { data, error } = await db.from("addresses").select("*").eq("user_id", userId).eq("id", id).maybeSingle();
  if (error) fail("getAddress", error);
  return data;
}

async function clearDefault(userId: string, exceptId?: string) {
  const db = await client();
  let q = db.from("addresses").update({ is_default: false }).eq("user_id", userId).eq("is_default", true);
  if (exceptId) q = q.neq("id", exceptId);
  const { error } = await q;
  if (error) fail("clearDefault", error);
}

export async function createAddress(userId: string, input: AddressInput): Promise<"ok" | "limit"> {
  const db = await client();
  const { count, error: countError } = await db
    .from("addresses")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId);
  if (countError) fail("createAddress count", countError);
  if ((count ?? 0) >= MAX_ADDRESSES) return "limit";
  // The first address becomes the default.
  const isDefault = input.is_default || count === 0;
  if (isDefault) await clearDefault(userId);
  const { error } = await db.from("addresses").insert({ ...input, is_default: isDefault, user_id: userId });
  if (error) fail("createAddress", error);
  return "ok";
}

export async function updateAddress(userId: string, id: string, input: AddressInput): Promise<boolean> {
  const db = await client();
  if (input.is_default) await clearDefault(userId, id);
  const { data, error } = await db
    .from("addresses")
    .update(input)
    .eq("user_id", userId)
    .eq("id", id)
    .select("id");
  if (error) fail("updateAddress", error);
  return data.length === 1;
}

export async function setDefaultAddress(userId: string, id: string): Promise<boolean> {
  await clearDefault(userId, id);
  const db = await client();
  const { data, error } = await db
    .from("addresses")
    .update({ is_default: true })
    .eq("user_id", userId)
    .eq("id", id)
    .select("id");
  if (error) fail("setDefaultAddress", error);
  return data.length === 1;
}

export async function deleteAddress(userId: string, id: string): Promise<void> {
  const db = await client();
  const { data, error } = await db
    .from("addresses")
    .delete()
    .eq("user_id", userId)
    .eq("id", id)
    .select("is_default");
  if (error) fail("deleteAddress", error);
  // Promote the oldest remaining address when the default was removed.
  if (data[0]?.is_default) {
    const { data: next, error: nextError } = await db
      .from("addresses")
      .select("id")
      .eq("user_id", userId)
      .order("created_at", { ascending: true })
      .limit(1);
    if (nextError) fail("deleteAddress promote", nextError);
    if (next[0]) await setDefaultAddress(userId, next[0].id);
  }
}

// Orders -------------------------------------------------------------------

export async function listOrders(userId: string, limit = 50): Promise<OrderSummary[]> {
  const db = await client();
  const { data, error } = await db
    .from("orders")
    .select("id, order_number, status, payment_status, total_paise, created_at, order_items(quantity)")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) fail("listOrders", error);
  return data.map(({ order_items, ...o }) => ({
    ...o,
    item_count: order_items.reduce((n, i) => n + i.quantity, 0),
  }));
}

export async function getOrderByNumber(userId: string, orderNumber: string) {
  const db = await client();
  const { data, error } = await db
    .from("orders")
    .select(
      `id, order_number, status, payment_status, created_at, email, phone, shipping_address,
       subtotal_paise, discount_paise, tax_paise, shipping_paise, total_paise, tax_inclusive, gst_rate_bp, coupon_code,
       order_items (id, product_name, product_slug, sku, size, colour, image_path, unit_price_paise, quantity, line_total_paise),
       order_status_history (to_status, created_at),
       payments (status, method, created_at),
       shipments (id, courier, awb, status, tracking_url, estimated_delivery, is_mock, shipped_at, delivered_at),
       returns (id, order_item_id, quantity, reason, status, refund_amount_paise, notes, created_at),
       refunds (id, amount_paise, status, is_mock, created_at, processed_at)`,
    )
    .eq("user_id", userId)
    .eq("order_number", orderNumber)
    .maybeSingle();
  if (error) fail("getOrderByNumber", error);
  return data;
}

export type OrderDetail = NonNullable<Awaited<ReturnType<typeof getOrderByNumber>>>;

// Returns ------------------------------------------------------------------

export class ReturnRequestError extends Error {
  constructor(readonly code: "forbidden" | "not_found" | "not_returnable" | "returns_closed" | "window_closed" | "bad_items" | "already_open" | "reason_required") {
    super(code);
  }
}

const RETURN_REFUSALS = /^(forbidden|not_found|not_returnable|returns_closed|window_closed|bad_items|already_open|reason_required)$/;

/** A customer asks to return items of their own delivered order (the database checks the window). */
export async function requestReturn(orderId: string, items: { order_item_id: string; quantity: number }[], reason: string): Promise<void> {
  const db = await client();
  const { error } = await db.rpc("request_return", { p_order_id: orderId, p_items: items, p_reason: reason });
  if (error) {
    if (error.code === "P0001" && RETURN_REFUSALS.test(error.message)) throw new ReturnRequestError(error.message as ReturnRequestError["code"]);
    fail("requestReturn", error);
  }
}

export async function listReturns(userId: string) {
  const db = await client();
  const { data, error } = await db
    .from("returns")
    .select("id, status, reason, quantity, refund_amount_paise, created_at, orders!inner(order_number, user_id), order_items(product_name, size, colour)")
    .eq("orders.user_id", userId)
    .order("created_at", { ascending: false });
  if (error) fail("listReturns", error);
  return data;
}

/** The customer's support requests, latest activity first. */
export async function listTickets(userId: string) {
  const db = await client();
  const { data, error } = await db
    .from("support_tickets")
    .select("id, ticket_number, subject, category, status, created_at, last_message_at, last_author, orders (order_number)")
    .eq("user_id", userId)
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) fail("listTickets", error);
  return data;
}

/** One of the customer's tickets with its messages, or null (RLS: own tickets only). */
export async function getTicket(userId: string, ticketNumber: string) {
  const db = await client();
  const { data, error } = await db
    .from("support_tickets")
    .select("id, ticket_number, subject, category, status, created_at, orders (order_number), support_messages (id, author, body, created_at)")
    .eq("user_id", userId)
    .eq("ticket_number", ticketNumber)
    .maybeSingle();
  if (error) fail("getTicket", error);
  if (!data) return null;
  return { ...data, support_messages: [...data.support_messages].sort((a, b) => a.created_at.localeCompare(b.created_at)) };
}
