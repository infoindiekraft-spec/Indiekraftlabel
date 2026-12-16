import "server-only";
import { getAdminSupabase } from "@/lib/supabase/admin";
import type { ShipmentStatus, Tracking } from "@/services/shipping";
import type { Json } from "@/types/database";

/*
 * Courier shipments. Staff actions are checked by the caller (assertRole) before these run;
 * writes use the service role so the webhook, the scheduled sync and staff share one path, and
 * tracking always goes through apply_shipment_tracking.
 */

export class ShipmentStateError extends Error {
  constructor(readonly code: "already_open" | "not_found") {
    super(code);
  }
}

function fail(context: string, error: { message: string; code?: string }): never {
  throw new Error(`shipping ${context}: ${error.code ?? ""} ${error.message}`.trim());
}

const SHIPMENT_FIELDS =
  "id, order_id, provider, provider_shipment_id, awb, courier, status, tracking_url, estimated_delivery, is_mock, pickup_date, attention, shipped_at, delivered_at, last_synced_at, created_at";

export type CourierShipment = {
  id: string;
  order_id: string;
  provider: string;
  provider_shipment_id: string | null;
  awb: string | null;
  courier: string | null;
  status: ShipmentStatus;
  tracking_url: string | null;
  estimated_delivery: string | null;
  is_mock: boolean;
  pickup_date: string | null;
  attention: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
  last_synced_at: string | null;
  created_at: string;
};

/** The order's live courier shipment, if any. */
export async function getLiveCourierShipment(orderId: string): Promise<CourierShipment | null> {
  const { data, error } = await getAdminSupabase()
    .from("shipments")
    .select(SHIPMENT_FIELDS)
    .eq("order_id", orderId)
    .neq("provider", "manual")
    .neq("status", "cancelled")
    .maybeSingle();
  if (error) fail("live shipment", error);
  return data;
}

export async function getCourierShipment(id: string): Promise<CourierShipment | null> {
  const { data, error } = await getAdminSupabase().from("shipments").select(SHIPMENT_FIELDS).eq("id", id).neq("provider", "manual").maybeSingle();
  if (error) fail("shipment", error);
  return data;
}

/** Reserves the order's one live courier shipment before calling the provider. */
export async function claimCourierShipment(orderId: string, provider: string, isMock: boolean): Promise<CourierShipment> {
  const { data, error } = await getAdminSupabase()
    .from("shipments")
    .insert({ order_id: orderId, provider, is_mock: isMock, status: "pending" })
    .select(SHIPMENT_FIELDS)
    .single();
  if (error) {
    if (error.code === "23505") throw new ShipmentStateError("already_open");
    fail("claim", error);
  }
  return data;
}

export type ShipmentPatch = Partial<
  Pick<CourierShipment, "provider_shipment_id" | "awb" | "courier" | "status" | "pickup_date" | "attention" | "estimated_delivery">
>;

export async function updateCourierShipment(id: string, patch: ShipmentPatch): Promise<void> {
  const { error } = await getAdminSupabase().from("shipments").update(patch).eq("id", id);
  if (error) {
    if (error.code === "23505") throw new ShipmentStateError("already_open");
    fail("update", error);
  }
}

/** Drops a claim that never reached the provider. */
export async function releaseClaim(id: string): Promise<void> {
  const { error } = await getAdminSupabase().from("shipments").delete().eq("id", id).eq("status", "pending").is("provider_shipment_id", null);
  if (error) fail("release", error);
}

/** Applies a tracking answer (webhook, scheduled sync or staff refresh). Returns the new status. */
export async function applyTracking(shipmentId: string, t: Partial<Tracking>): Promise<ShipmentStatus> {
  const events = (t.events ?? [])
    .filter((e) => e.at)
    .map((e) => ({ at: e.at, status: e.status ?? "update", activity: e.activity, location: e.location }));
  const { data, error } = await getAdminSupabase().rpc("apply_shipment_tracking", {
    p_shipment_id: shipmentId,
    ...(t.status ? { p_status: t.status } : {}),
    ...(t.courierName ? { p_courier: t.courierName } : {}),
    ...(t.estimatedDelivery ? { p_estimated_delivery: t.estimatedDelivery } : {}),
    ...(t.deliveredAt ? { p_delivered_at: t.deliveredAt } : {}),
    ...(t.trackingUrl ? { p_tracking_url: t.trackingUrl } : {}),
    p_events: events as unknown as Json,
  });
  if (error) {
    if (error.code === "P0001" && error.message === "not_found") throw new ShipmentStateError("not_found");
    fail("apply tracking", error);
  }
  return data;
}

export async function findCourierShipmentByAwb(awb: string): Promise<CourierShipment | null> {
  const { data, error } = await getAdminSupabase().from("shipments").select(SHIPMENT_FIELDS).eq("awb", awb).neq("provider", "manual").maybeSingle();
  if (error) fail("by awb", error);
  return data;
}

/** Live shipments with an AWB, least recently synced first. */
export async function shipmentsToSync(limit: number): Promise<CourierShipment[]> {
  const { data, error } = await getAdminSupabase()
    .from("shipments")
    .select(SHIPMENT_FIELDS)
    .neq("provider", "manual")
    .not("awb", "is", null)
    .not("status", "in", "(delivered,rto_delivered,cancelled)")
    .order("last_synced_at", { ascending: true, nullsFirst: true })
    .limit(limit);
  if (error) fail("to sync", error);
  return data;
}

/** What a customer sees on the tracking page. Call only after the access check. */
export async function getOrderTracking(orderId: string) {
  const { data, error } = await getAdminSupabase()
    .from("shipments")
    .select("id, provider, courier, awb, status, tracking_url, estimated_delivery, is_mock, shipped_at, delivered_at, created_at, shipment_events (status, description, location, occurred_at)")
    .eq("order_id", orderId)
    .neq("status", "cancelled")
    .order("created_at", { ascending: false });
  if (error) fail("order tracking", error);
  return data.map(({ shipment_events, ...s }) => ({
    ...s,
    events: [...shipment_events].sort((a, b) => b.occurred_at.localeCompare(a.occurred_at)),
  }));
}

export type OrderTracking = Awaited<ReturnType<typeof getOrderTracking>>;

/** Order facts a courier shipment needs. */
export async function getOrderForShipping(orderId: string) {
  const { data, error } = await getAdminSupabase()
    .from("orders")
    .select("id, order_number, email, phone, status, created_at, shipping_address, subtotal_paise, discount_paise, shipping_paise, order_items (sku, product_name, quantity, unit_price_paise)")
    .eq("id", orderId)
    .maybeSingle();
  if (error) fail("order", error);
  return data;
}
