// @vitest-environment node
import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { ShippingProvider } from "@/services/shipping/types";
import type { Database } from "@/types/database";

vi.mock("server-only", () => ({}));

/*
 * Booking couriers and tracking against the local database with the TEST/MOCK adapter (and a
 * failing wrapper around it): each step saved before the next, carrying on after a failure
 * without booking twice, the order following the parcel, cancelling before pickup, and the
 * courier webhook with its token.
 */
if (!process.env.NEXT_PUBLIC_SUPABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");
process.env.SHIPROCKET_WEBHOOK_TOKEN = "integration-courier-token";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const local = !!url && !!process.env.SUPABASE_SERVICE_ROLE_KEY && ["127.0.0.1", "localhost"].includes(new URL(url).hostname);
const db = local ? createClient<Database>(url!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } }) : null;

const key = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const email = `e2e-ship-${key}@example.com`;
const T0 = Date.parse("2026-12-16T06:00:00Z");

type Fulfil = typeof import("@/features/shipping/fulfil");
type Shipping = typeof import("@/services/shipping");
type Mock = typeof import("@/services/shipping/mock");
let fulfil: Fulfil;
let shipping: Shipping;
let mockMod: Mock;

let seq = 0;
async function order(status: Database["public"]["Enums"]["order_status"] = "confirmed") {
  seq++;
  const { data, error } = await db!
    .from("orders")
    .insert({
      email,
      phone: "+919812345678",
      status,
      payment_status: status === "pending_payment" ? "created" : "captured",
      shipping_address: { name: "Ship Tester", phone: "+919812345678", line1: "1 MG Road", city: "Pune", state: "Maharashtra", pincode: "411001" },
      subtotal_paise: 199800,
      discount_paise: 0,
      total_paise: 199800,
      tax_inclusive: true,
      gst_rate_bp: 500,
    })
    .select("id, order_number")
    .single();
  if (error) throw error;
  const { error: itemError } = await db!.from("order_items").insert({
    order_id: data.id,
    product_name: "Test Shirt",
    sku: `TEST-${seq}`,
    size: "M",
    colour: "Black",
    unit_price_paise: 99900,
    quantity: 2,
    line_total_paise: 199800,
  });
  if (itemError) throw itemError;
  return data;
}

function mockSetup(now: () => number = () => T0) {
  return { provider: new mockMod.MockShippingProvider("400001", now), parcelFor: (u: number) => shipping.parcel(u, 500, "30x25x5") };
}

/** The mock with chosen steps failing, counting calls. */
function flakySetup(fail: { create?: number; awb?: number; pickup?: number }) {
  const base = mockSetup();
  const real: ShippingProvider = base.provider;
  const calls = { create: 0, awb: 0, pickup: 0 };
  const provider = Object.create(base.provider) as ShippingProvider;
  provider.createShipment = async (input) => {
    calls.create++;
    if (calls.create <= (fail.create ?? 0)) throw new shipping.ShippingError("unavailable", "Mock: down");
    return real.createShipment(input);
  };
  provider.assignAwb = async (id, courier) => {
    calls.awb++;
    if (calls.awb <= (fail.awb ?? 0)) throw new shipping.ShippingError("rejected", "Mock: wallet empty for +919812345678");
    return real.assignAwb(id, courier);
  };
  provider.requestPickup = async (id) => {
    calls.pickup++;
    if (calls.pickup <= (fail.pickup ?? 0)) throw new shipping.ShippingError("rate_limited", "Mock: slow down");
    return real.requestPickup(id);
  };
  return { setup: { ...base, provider }, calls };
}

async function shipmentsOf(orderId: string) {
  const { data, error } = await db!.from("shipments").select("*").eq("order_id", orderId).order("created_at");
  if (error) throw error;
  return data;
}
async function orderStatus(orderId: string) {
  return (await db!.from("orders").select("status").eq("id", orderId).single()).data?.status;
}

describe.skipIf(!local)("courier booking and tracking (database)", () => {
  beforeAll(async () => {
    fulfil = await import("@/features/shipping/fulfil");
    shipping = await import("@/services/shipping");
    mockMod = await import("@/services/shipping/mock");
  });

  afterAll(async () => {
    await db?.from("orders").delete().eq("email", email);
  });

  it("books the labelled mock courier: shipment, AWB and pickup, saved on the order", async () => {
    const o = await order();
    const shipment = await fulfil.shipOrder(o.id, mockSetup());
    expect(shipment).toMatchObject({ provider: "mock", is_mock: true, status: "pickup_scheduled", courier: "TEST/MOCK courier", attention: null });
    expect(shipment.awb).toMatch(/^MOCK/);
    expect(shipment.provider_shipment_id).toMatch(/^MOCK-SHIP-/);
    expect(shipment.pickup_date).not.toBeNull();
    expect(await orderStatus(o.id)).toBe("confirmed");

    // Booking again books nothing new.
    const again = await fulfil.shipOrder(o.id, mockSetup());
    expect(again.awb).toBe(shipment.awb);
    expect(await shipmentsOf(o.id)).toHaveLength(1);
  });

  it("refuses unpaid orders and a missing provider", async () => {
    const unpaid = await order("pending_payment");
    await expect(fulfil.shipOrder(unpaid.id, mockSetup())).rejects.toMatchObject({ reason: "not_shippable" });
    await expect(fulfil.shipOrder(unpaid.id, null)).rejects.toMatchObject({ reason: "not_configured" });
    expect(await shipmentsOf(unpaid.id)).toEqual([]);
  });

  it("frees the order when the provider order could not be created", async () => {
    const o = await order();
    const { setup } = flakySetup({ create: 1 });
    await expect(fulfil.shipOrder(o.id, setup)).rejects.toMatchObject({ reason: "unavailable" });
    expect(await shipmentsOf(o.id)).toEqual([]);
  });

  it("stops where a step failed, says why without provider text, and carries on without booking twice", async () => {
    const o = await order();
    const { setup, calls } = flakySetup({ awb: 1, pickup: 1 });

    await expect(fulfil.shipOrder(o.id, setup)).rejects.toMatchObject({ reason: "rejected" });
    let [s] = await shipmentsOf(o.id);
    expect(s).toMatchObject({ status: "created", awb: null });
    expect(s.provider_shipment_id).toMatch(/^MOCK-SHIP-/);
    expect(s.attention).toMatch(/^Courier not assigned yet\. Shiprocket refused this step/);
    expect(s.attention).not.toContain("9812345678");

    await expect(fulfil.shipOrder(o.id, setup)).rejects.toMatchObject({ reason: "rate_limited" });
    [s] = await shipmentsOf(o.id);
    expect(s.awb).toMatch(/^MOCK/);
    expect(s.attention).toMatch(/^Pickup not requested yet/);

    const done = await fulfil.shipOrder(o.id, setup);
    expect(done).toMatchObject({ status: "pickup_scheduled", attention: null });
    expect(calls).toEqual({ create: 1, awb: 2, pickup: 2 });
    expect(await shipmentsOf(o.id)).toHaveLength(1);
  });

  it("moves the order along as tracking arrives, with labelled test scans", async () => {
    const o = await order("packed");
    const shipment = await fulfil.shipOrder(o.id, mockSetup());
    const issued = mockMod.mockIssuedAt(shipment.awb!)!;
    await fulfil.syncShipment(shipment, mockSetup(() => issued + 20 * 3_600_000));
    expect(await orderStatus(o.id)).toBe("shipped");
    const { data: events } = await db!.from("shipment_events").select("status, description").eq("shipment_id", shipment.id).order("occurred_at");
    expect(events!.map((e) => e.status)).toEqual(["pickup_scheduled", "picked_up", "in_transit"]);
    expect(events!.every((e) => e.description?.startsWith("TEST/MOCK"))).toBe(true);

    await fulfil.syncShipment(shipment, mockSetup(() => issued + 50 * 3_600_000));
    expect(await orderStatus(o.id)).toBe("delivered");

    const { trackingFor } = await import("@/features/shipping/tracking");
    const view = await trackingFor({ id: o.id, order_number: o.order_number, status: "delivered" });
    expect(view.shipments[0]).toMatchObject({ status: "delivered", isMock: true, trackingUrl: null, estimatedDelivery: null });
    expect(view.shipments[0].events[0].text).toBe("TEST/MOCK: Delivered");
  });

  it("refuses to continue a shipment made with another provider", async () => {
    const o = await order();
    await fulfil.shipOrder(o.id, mockSetup());
    const other = { ...mockSetup(), provider: Object.assign(Object.create(mockSetup().provider), { name: "shiprocket" }) };
    await expect(fulfil.shipOrder(o.id, other)).rejects.toMatchObject({ reason: "provider_changed" });
  });

  it("cancels before pickup only, leaving the order as it is, and allows booking again", async () => {
    const o = await order();
    const first = await fulfil.shipOrder(o.id, mockSetup());
    expect(await fulfil.cancelShipment(first.id, mockSetup())).toEqual({ cancelledWithProvider: true });
    expect(await orderStatus(o.id)).toBe("confirmed");
    const second = await fulfil.shipOrder(o.id, mockSetup());
    expect(second.id).not.toBe(first.id);
    await fulfil.syncShipment(second, mockSetup(() => mockMod.mockIssuedAt(second.awb!)! + 7 * 3_600_000));
    await expect(fulfil.cancelShipment(second.id, mockSetup())).rejects.toMatchObject({ reason: "not_cancellable" });
  });

  it("applies courier webhooks only with the token, and ignores unknown AWBs", async () => {
    const o = await order();
    const shipment = await fulfil.shipOrder(o.id, mockSetup());
    const { POST } = await import("@/app/api/webhooks/courier-updates/route");
    const send = (body: unknown, token = "integration-courier-token") =>
      POST(new Request("http://localhost/api/webhooks/courier-updates", { method: "POST", headers: { "x-api-key": token, "content-type": "application/json" }, body: JSON.stringify(body) }));
    const payload = {
      awb: shipment.awb,
      courier_name: "TEST/MOCK courier",
      current_status: "DELIVERED",
      shipment_status: "DELIVERED",
      etd: "2026-12-19 18:00:00",
      delivered_date: "2026-12-19 15:30:00",
      scans: [
        { date: "2026-12-19 09:00:00", activity: "Out for delivery", location: "Pune", "sr-status-label": "OUT FOR DELIVERY" },
        { date: "2026-12-19 15:30:00", activity: "Delivered", location: "Pune", "sr-status-label": "DELIVERED" },
      ],
    };

    expect((await send(payload, "wrong-token-of-same-size!")).status).toBe(401);
    expect(await orderStatus(o.id)).toBe("confirmed");

    const res = await send(payload);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, status: "delivered" });
    expect(await orderStatus(o.id)).toBe("delivered");
    const [s] = await shipmentsOf(o.id);
    expect(s.delivered_at).toBe(new Date("2026-12-19T10:00:00Z").toISOString().replace(".000Z", "+00:00"));

    // The same delivery again changes nothing; an unknown AWB is acknowledged and ignored.
    expect((await send(payload)).status).toBe(200);
    expect(await (await send({ ...payload, awb: "UNKNOWN12345" })).json()).toEqual({ ok: true, ignored: "unknown awb" });
    expect(await (await send({ hello: "test" })).json()).toEqual({ ok: true, ignored: "no awb" });
  });
});
