import "server-only";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { getServerSupabase } from "@/lib/supabase/server";
import type { OrderStatus } from "@/lib/order-status";
import type { Json } from "@/types/database";

/*
 * Orders in the admin. Reads and fulfilment run as the signed-in staff member (RLS);
 * returns and refunds go through database functions that check the role again.
 */

export const ORDER_PAGE_SIZE = 25;

export const ORDER_VIEWS = {
  all: { label: "All", statuses: null },
  to_fulfil: { label: "To fulfil", statuses: ["confirmed", "processing", "packed"] },
  in_transit: { label: "In transit", statuses: ["shipped", "out_for_delivery"] },
  delivered: { label: "Delivered", statuses: ["delivered"] },
  returns: { label: "Returns", statuses: ["return_requested", "returned"] },
  refunds: { label: "Cancelled and refunds", statuses: ["cancelled", "refund_initiated", "refunded"] },
  unpaid: { label: "Not paid", statuses: ["pending_payment", "payment_failed"] },
} as const satisfies Record<string, { label: string; statuses: readonly OrderStatus[] | null }>;
export type OrderView = keyof typeof ORDER_VIEWS;

export class OrderAdminError extends Error {
  constructor(
    readonly code:
      | "forbidden" | "not_found" | "not_returnable" | "returns_closed" | "window_closed" | "bad_items" | "already_open"
      | "reason_required" | "transition_not_allowed" | "not_refundable" | "too_much" | "bad_returns" | "duplicate_refund",
  ) {
    super(code);
  }
}

const REFUSALS = /^(forbidden|not_found|not_returnable|returns_closed|window_closed|bad_items|already_open|reason_required|transition_not_allowed|not_refundable|too_much|bad_returns|duplicate_refund)$/;

async function client() {
  const db = await getServerSupabase();
  if (!db) throw new Error("Supabase is not configured");
  return db;
}

function fail(context: string, error: { message: string; code?: string }): never {
  if (error.code === "P0001" && REFUSALS.test(error.message)) throw new OrderAdminError(error.message as OrderAdminError["code"]);
  throw new Error(`admin orders ${context}: ${error.code ?? ""} ${error.message}`.trim());
}

export async function listAdminOrders({ q, view, page }: { q: string; view: OrderView; page: number }) {
  const db = await client();
  let query = db
    .from("orders")
    .select("id, order_number, email, phone, status, payment_status, total_paise, created_at, shipping_address, payments (provider), order_items (quantity)", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * ORDER_PAGE_SIZE, page * ORDER_PAGE_SIZE - 1);
  const statuses = ORDER_VIEWS[view].statuses;
  if (statuses) query = query.in("status", statuses);
  const term = q.replace(/[%_,()\\]/g, " ").trim();
  if (term) query = query.or(`order_number.ilike.%${term}%,email.ilike.%${term}%,phone.ilike.%${term}%`);
  const { data, error, count } = await query;
  if (error) fail("list", error);
  return {
    total: count ?? 0,
    orders: data.map(({ payments, order_items, shipping_address, ...o }) => ({
      ...o,
      name: (shipping_address as { name?: string } | null)?.name ?? null,
      items: order_items.reduce((n, i) => n + i.quantity, 0),
      mock: payments.some((p) => p.provider === "mock"),
    })),
  };
}

export type AdminOrderListItem = Awaited<ReturnType<typeof listAdminOrders>>["orders"][number];

export async function getAdminOrder(id: string) {
  const db = await client();
  const { data, error } = await db
    .from("orders")
    .select(
      `*, order_items (*), order_status_history (id, from_status, to_status, changed_by, note, created_at),
       payments (id, provider, provider_payment_id, amount_paise, status, method, error_description, verified_at, refund_id, created_at),
       shipments (id, provider, provider_shipment_id, courier, awb, tracking_url, status, estimated_delivery, pickup_date, attention, last_synced_at, is_mock, shipped_at, delivered_at, shipment_events (status, description, location, occurred_at)),
       returns (id, order_item_id, quantity, reason, status, refund_amount_paise, notes, restocked, received_at, refund_id, created_at),
       refunds (id, provider, provider_refund_id, amount_paise, reason, status, is_mock, recorded_only, created_at, processed_at)`,
    )
    .eq("id", id)
    .maybeSingle();
  if (error) fail("get", error);
  return data;
}

export type AdminOrder = NonNullable<Awaited<ReturnType<typeof getAdminOrder>>>;

export type ShipmentInput = { courier: string; awb: string; tracking_url: string | null; estimated_delivery: string | null };

/** Adds or updates the order's manual shipment (courier, AWB, tracking link). */
export async function saveManualShipment(orderId: string, input: ShipmentInput): Promise<void> {
  const db = await client();
  const { data: existing, error: readError } = await db.from("shipments").select("id").eq("order_id", orderId).eq("provider", "manual").maybeSingle();
  if (readError) fail("shipment read", readError);
  const { error } = existing
    ? await db.from("shipments").update(input).eq("id", existing.id)
    : await db.from("shipments").insert({ ...input, order_id: orderId, provider: "manual", status: "created" });
  if (error) {
    if (error.code === "23505") throw new OrderAdminError("already_open");
    fail("shipment", error);
  }
}

export async function openReturn(orderId: string, items: { order_item_id: string; quantity: number }[], reason: string): Promise<number> {
  const db = await client();
  const { data, error } = await db.rpc("request_return", { p_order_id: orderId, p_items: items as unknown as Json, p_reason: reason });
  if (error) fail("return", error);
  return data;
}

export async function decideReturn(returnId: string, status: "approved" | "rejected" | "received" | "cancelled", note: string, restock: boolean) {
  const db = await client();
  const { error } = await db.rpc("admin_decide_return", { p_return_id: returnId, p_status: status, p_note: note || undefined, p_restock: restock });
  if (error) fail("decide return", error);
}

export async function refundCheck(orderId: string) {
  const db = await client();
  const { data, error } = await db.rpc("admin_refund_check", { p_order_id: orderId });
  if (error) fail("refund check", error);
  const row = data[0];
  if (!row) throw new OrderAdminError("not_refundable");
  return row;
}

export async function recordRefund(input: {
  orderId: string;
  providerRefundId: string;
  amount: number;
  reason: string;
  returnIds: string[];
  isMock: boolean;
  recordedOnly: boolean;
}): Promise<string> {
  const db = await client();
  const { data, error } = await db.rpc("admin_record_refund", {
    p_order_id: input.orderId,
    p_provider_refund_id: input.providerRefundId,
    p_amount_paise: input.amount,
    p_reason: input.reason,
    p_return_ids: input.returnIds,
    p_is_mock: input.isMock,
    p_recorded_only: input.recordedOnly,
  });
  if (error) fail("record refund", error);
  return data;
}

/**
 * The test provider has no webhook, so its refunds complete at once (service role, the same
 * call the Razorpay webhook makes). Never used for real refunds.
 */
export async function completeMockRefund(providerRefundId: string): Promise<void> {
  if (!providerRefundId.startsWith("mock_rfnd_")) throw new Error("only mock refunds complete here");
  const { error } = await getAdminSupabase().rpc("mark_payment_refunded", { p_refund_id: providerRefundId });
  if (error) fail("complete mock refund", error);
}
