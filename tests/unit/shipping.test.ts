// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { MockShippingProvider, mockIssuedAt } from "@/services/shipping/mock";
import {
  indianMobile,
  isoDate,
  isoDateTime,
  istDateTime,
  resetShiprocketTokens,
  SHIPROCKET_API,
  ShiprocketProvider,
} from "@/services/shipping/shiprocket";
import { shiprocketStatus } from "@/services/shipping/shiprocket-status";
import { ShippingError, type NewShipment } from "@/services/shipping/types";

const config = { email: "api-user@example.com", password: "not-a-real-password", pickupLocation: "Warehouse", pickupPincode: "400001" };
const parcel = { weightGrams: 750, lengthCm: 30, breadthCm: 25, heightCm: 5 };

type Call = { method: string; url: string; auth: string | null; body: unknown };

/** A fetch that answers from a queue of [status, body] per path prefix and records each call. */
function fakeFetch(routes: Record<string, [number, unknown][]>) {
  const calls: Call[] = [];
  const fn = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const headers = new Headers(init?.headers);
    calls.push({
      method: init?.method ?? "GET",
      url,
      auth: headers.get("authorization"),
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    const path = url.slice(SHIPROCKET_API.length);
    const key = Object.keys(routes).find((p) => path.startsWith(p));
    const queue = key ? routes[key] : undefined;
    if (!queue?.length) throw new Error(`unexpected call ${path}`);
    const [status, body] = queue.length > 1 ? queue.shift()! : queue[0];
    if (status === 0) throw new TypeError("fetch failed");
    return new Response(body === undefined ? "" : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return { fn, calls };
}

const login = (token = "tok-1"): [number, unknown] => [200, { id: 1, email: config.email, token }];

beforeEach(() => resetShiprocketTokens());

describe("Shiprocket status labels", () => {
  it.each([
    ["AWB Assigned", "created"],
    ["PICKUP SCHEDULED", "pickup_scheduled"],
    ["Out For Pickup", "pickup_scheduled"],
    ["Picked Up", "picked_up"],
    ["SHIPPED", "in_transit"],
    ["IN TRANSIT", "in_transit"],
    ["Reached Destination Hub", "in_transit"],
    ["OUT FOR DELIVERY", "out_for_delivery"],
    ["DELIVERED", "delivered"],
    ["UNDELIVERED", "failed_delivery"],
    ["RTO INITIATED", "rto_initiated"],
    ["RTO In Transit", "rto_initiated"],
    ["RTO Out For Delivery", "rto_initiated"],
    ["RTO DELIVERED", "rto_delivered"],
    ["CANCELED", "cancelled"],
    ["Cancelled", "cancelled"],
  ])("%s → %s", (label, status) => {
    expect(shiprocketStatus(label)).toBe(status);
  });

  it.each(["", "NA", "Delayed", "Misrouted", null, undefined])("%s has no match", (label) => {
    expect(shiprocketStatus(label)).toBeNull();
  });
});

describe("Shiprocket helpers", () => {
  it("keeps the last 10 digits of a phone number", () => {
    expect(indianMobile("+91 98765-43210")).toBe("9876543210");
  });
  it("formats order dates in India time", () => {
    expect(istDateTime(new Date("2026-12-16T20:00:00Z"))).toBe("2026-12-17 01:30");
  });
  it("reads dates and India-time timestamps", () => {
    expect(isoDate("2026-12-20 18:00:00")).toBe("2026-12-20");
    expect(isoDate("Dec 20, 2026")).toBe("2026-12-20");
    expect(isoDate("soon")).toBeNull();
    expect(isoDateTime("2026-12-20 18:00:00")).toBe("2026-12-20T12:30:00.000Z");
    expect(isoDateTime("NA")).toBeNull();
  });
});

describe("Shiprocket adapter", () => {
  it("logs in once, sends the token, and reuses it", async () => {
    const serviceable = [200, { status: 200, data: { available_courier_companies: [] } }] as [number, unknown];
    const f = fakeFetch({ "/auth/login": [login()], "/courier/serviceability/": [serviceable] });
    const sr = new ShiprocketProvider(config, f.fn);
    await sr.checkServiceability({ deliveryPincode: "560001", parcel, cod: false, declaredValue: 199_900 });
    await sr.checkServiceability({ deliveryPincode: "560001", parcel, cod: false, declaredValue: 199_900 });
    expect(f.calls.map((c) => c.url.slice(SHIPROCKET_API.length).split("?")[0])).toEqual([
      "/auth/login",
      "/courier/serviceability/",
      "/courier/serviceability/",
    ]);
    expect(f.calls[0].body).toEqual({ email: config.email, password: config.password });
    expect(f.calls[0].auth).toBeNull();
    expect(f.calls[1].auth).toBe("Bearer tok-1");
  });

  it("shares one login between requests that start together", async () => {
    const serviceable = [200, { data: { available_courier_companies: [] } }] as [number, unknown];
    const f = fakeFetch({ "/auth/login": [login()], "/courier/serviceability/": [serviceable] });
    const sr = new ShiprocketProvider(config, f.fn);
    const q = { deliveryPincode: "560001", parcel, cod: false, declaredValue: 100 };
    await Promise.all([sr.checkServiceability(q), sr.checkServiceability(q), sr.checkServiceability(q)]);
    expect(f.calls.filter((c) => c.url.endsWith("/auth/login"))).toHaveLength(1);
  });

  it("logs in again once when the token is refused", async () => {
    const f = fakeFetch({
      "/auth/login": [login("old"), login("new")],
      "/courier/serviceability/": [[401, { message: "Token has expired" }], [200, { data: { available_courier_companies: [] } }]],
    });
    const sr = new ShiprocketProvider(config, f.fn);
    await sr.checkServiceability({ deliveryPincode: "560001", parcel, cod: false, declaredValue: 100 });
    expect(f.calls.map((c) => c.auth)).toEqual([null, "Bearer old", null, "Bearer new"]);
  });

  it("renews the token after a day", async () => {
    let now = Date.parse("2026-12-16T00:00:00Z");
    const f = fakeFetch({
      "/auth/login": [login("first"), login("second")],
      "/courier/track/awb/": [[200, { tracking_data: { track_status: 0 } }]],
    });
    const sr = new ShiprocketProvider(config, f.fn, () => now);
    await sr.track("AWB1");
    now += 25 * 60 * 60 * 1000;
    await sr.track("AWB1");
    expect(f.calls.filter((c) => c.url.endsWith("/auth/login"))).toHaveLength(2);
    expect(f.calls.at(-1)!.auth).toBe("Bearer second");
  });

  it("reports a bad API user as an auth failure", async () => {
    const f = fakeFetch({ "/auth/login": [[400, { message: "Invalid email and password combination" }]] });
    const sr = new ShiprocketProvider(config, f.fn);
    const err = await sr.track("AWB1").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ShippingError);
    expect((err as ShippingError).reason).toBe("auth");
    expect((err as ShippingError).message).not.toContain("password");
  });

  it("asks for serviceability with the pickup PIN, parcel, kg and rupees", async () => {
    const f = fakeFetch({
      "/auth/login": [login()],
      "/courier/serviceability/": [
        [
          200,
          {
            status: 200,
            data: {
              recommended_courier_company_id: 24,
              available_courier_companies: [
                { courier_company_id: 24, courier_name: "Courier A", rate: 72.5, cod_charges: 30, estimated_delivery_days: "3", etd: "Dec 19, 2026", cod: 1 },
                { courier_company_id: 51, courier_name: "Courier B", rate: "N/A", estimated_delivery_days: "", cod: 0 },
                { courier_company_id: 99, courier_name: "Blocked", rate: 10, blocked: 1 },
              ],
            },
          },
        ],
      ],
    });
    const sr = new ShiprocketProvider(config, f.fn);
    const result = await sr.checkServiceability({ deliveryPincode: "560001", parcel, cod: true, declaredValue: 199_950 });
    const q = new URL(f.calls[1].url).searchParams;
    expect(Object.fromEntries(q)).toEqual({
      pickup_postcode: "400001",
      delivery_postcode: "560001",
      weight: "0.75",
      length: "30",
      breadth: "25",
      height: "5",
      cod: "1",
      declared_value: "2000",
    });
    expect(result).toEqual({
      serviceable: true,
      recommendedCourierId: "24",
      couriers: [
        { courierId: "24", courierName: "Courier A", rate: 7250, codCharge: 3000, etaDays: 3, estimatedDelivery: "2026-12-19", codAvailable: true },
        { courierId: "51", courierName: "Courier B", rate: null, codCharge: null, etaDays: null, estimatedDelivery: null, codAvailable: false },
      ],
    });
  });

  it("treats Shiprocket's 404 as not serviceable", async () => {
    const f = fakeFetch({
      "/auth/login": [login()],
      "/courier/serviceability/": [[404, { status: 404, message: "No Courier Serviceable" }]],
    });
    const sr = new ShiprocketProvider(config, f.fn);
    expect(await sr.checkServiceability({ deliveryPincode: "799999", parcel, cod: false, declaredValue: 100 })).toEqual({ serviceable: false });
  });

  it("retries a read once on a server error, then gives up as unavailable", async () => {
    const f = fakeFetch({ "/auth/login": [login()], "/courier/track/awb/": [[502, null]] });
    const sr = new ShiprocketProvider(config, f.fn);
    const err = await sr.track("AWB1").catch((e: unknown) => e);
    expect((err as ShippingError).reason).toBe("unavailable");
    expect(f.calls.filter((c) => c.url.includes("/track/"))).toHaveLength(2);
  });

  it("reports a network failure as unavailable", async () => {
    const f = fakeFetch({ "/auth/login": [login()], "/courier/track/awb/": [[0, null]] });
    const sr = new ShiprocketProvider(config, f.fn);
    expect(((await sr.track("AWB1").catch((e: unknown) => e)) as ShippingError).reason).toBe("unavailable");
  });

  it("reports rate limits, and keeps provider text out of errors", async () => {
    const f = fakeFetch({ "/auth/login": [login()], "/orders/create/adhoc": [[429, undefined]] });
    const sr = new ShiprocketProvider(config, f.fn);
    const err = (await sr.createShipment(newShipment()).catch((e: unknown) => e)) as ShippingError;
    expect(err.reason).toBe("rate_limited");

    const g = fakeFetch({
      "/auth/login": [login()],
      "/orders/create/adhoc": [[422, { message: "The billing phone 9876543210 is invalid", errors: {} }]],
    });
    const rejected = (await new ShiprocketProvider(config, g.fn).createShipment(newShipment()).catch((e: unknown) => e)) as ShippingError;
    expect(rejected.reason).toBe("rejected");
    expect(rejected.message).toBe("Shiprocket POST /orders/create/adhoc: 422");
    // Writes are never retried: Shiprocket has no idempotency key.
    expect(g.calls.filter((c) => c.url.endsWith("/orders/create/adhoc"))).toHaveLength(1);
  });

  it("creates the order with our order number, the pickup location and rupee amounts", async () => {
    const f = fakeFetch({
      "/auth/login": [login()],
      "/orders/create/adhoc": [[200, { order_id: 9001, shipment_id: 8001, status: "NEW", awb_code: "" }]],
    });
    const sr = new ShiprocketProvider(config, f.fn);
    expect(await sr.createShipment(newShipment())).toEqual({ providerOrderId: "9001", providerShipmentId: "8001" });
    expect(f.calls[1].body).toEqual({
      order_id: "IK-2026-000123",
      order_date: "2026-12-16 15:30",
      pickup_location: "Warehouse",
      billing_customer_name: "Arjun",
      billing_last_name: "Mehta Rao",
      billing_address: "12 Hill Road",
      billing_address_2: "Flat 4",
      billing_city: "Bengaluru",
      billing_state: "Karnataka",
      billing_country: "India",
      billing_pincode: "560001",
      billing_email: "buyer@example.com",
      billing_phone: "9876543210",
      shipping_is_billing: true,
      order_items: [{ name: "Linen Shirt", sku: "LS-M-BLU", units: 2, selling_price: 1499.5 }],
      payment_method: "Prepaid",
      sub_total: 2999,
      shipping_charges: 0,
      weight: 0.75,
      length: 30,
      breadth: 25,
      height: 5,
    });
  });

  it("fails clearly when the answer has no shipment id", async () => {
    const f = fakeFetch({ "/auth/login": [login()], "/orders/create/adhoc": [[200, { order_id: 9001, shipment_id: null }]] });
    const err = (await new ShiprocketProvider(config, f.fn).createShipment(newShipment()).catch((e: unknown) => e)) as ShippingError;
    expect(err.reason).toBe("rejected");
  });

  it("assigns an AWB, with or without a chosen courier", async () => {
    const f = fakeFetch({
      "/auth/login": [login()],
      "/courier/assign/awb": [
        [200, { awb_assign_status: 1, response: { data: { awb_code: "1234567890", courier_company_id: 24, courier_name: "Courier A" } } }],
        [200, { awb_assign_status: 0, message: "Wallet balance is low" }],
      ],
    });
    const sr = new ShiprocketProvider(config, f.fn);
    expect(await sr.assignAwb("8001", "24")).toEqual({ awb: "1234567890", courierId: "24", courierName: "Courier A" });
    expect(f.calls[1].body).toEqual({ shipment_id: 8001, is_return: 0, courier_id: 24 });
    const err = (await sr.assignAwb("8001").catch((e: unknown) => e)) as ShippingError;
    expect(err.reason).toBe("rejected");
    expect(f.calls[2].body).toEqual({ shipment_id: 8001, is_return: 0 });
  });

  it("requests a pickup", async () => {
    const f = fakeFetch({
      "/auth/login": [login()],
      "/courier/generate/pickup": [[200, { pickup_status: 1, response: { pickup_scheduled_date: "2026-12-17 10:00:00" } }]],
    });
    expect(await new ShiprocketProvider(config, f.fn).requestPickup("8001")).toEqual({ pickupDate: "2026-12-17" });
    expect(f.calls[1].body).toEqual({ shipment_id: [8001] });
  });

  it("maps tracking to our statuses, newest event first", async () => {
    const f = fakeFetch({
      "/auth/login": [login()],
      "/courier/track/awb/": [
        [
          200,
          {
            tracking_data: {
              track_status: 1,
              shipment_status: 18,
              shipment_track: [{ current_status: "In Transit-AT SOURCE HUB", courier_name: "Courier A", edd: "2026-12-19 18:00:00", delivered_date: null }],
              shipment_track_activities: [
                { date: "2026-12-17 14:10:00", activity: "Shipment further connected", location: "Mumbai Hub", "sr-status-label": "IN TRANSIT" },
                { date: "2026-12-17 09:00:00", activity: "Shipment picked up", location: "Mumbai", "sr-status-label": "PICKED UP" },
                { date: "2026-12-16 18:00:00", activity: "Manifested", location: "", "sr-status-label": "NA" },
              ],
              track_url: "https://shiprocket.co/tracking/1234567890",
            },
          },
        ],
      ],
    });
    const t = await new ShiprocketProvider(config, f.fn).track("1234567890");
    expect(f.calls[1].url).toBe(`${SHIPROCKET_API}/courier/track/awb/1234567890`);
    expect(t).toEqual({
      status: "in_transit",
      courierName: "Courier A",
      estimatedDelivery: "2026-12-19",
      deliveredAt: null,
      trackingUrl: "https://shiprocket.co/tracking/1234567890",
      events: [
        { at: "2026-12-17T08:40:00.000Z", status: "in_transit", activity: "Shipment further connected", location: "Mumbai Hub" },
        { at: "2026-12-17T03:30:00.000Z", status: "picked_up", activity: "Shipment picked up", location: "Mumbai" },
        { at: "2026-12-16T12:30:00.000Z", status: null, activity: "Manifested", location: null },
      ],
    });
  });

  it("returns empty tracking when Shiprocket has no scans yet", async () => {
    const f = fakeFetch({ "/auth/login": [login()], "/courier/track/awb/": [[200, { tracking_data: { track_status: 0, error: "Aahh! There is no activities found in our DB." } }]] });
    const t = await new ShiprocketProvider(config, f.fn).track("1234567890");
    expect(t.events).toEqual([]);
    expect(t.status).toBeNull();
    expect(t.trackingUrl).toBeNull();
  });

  it("cancels by AWB", async () => {
    const f = fakeFetch({ "/auth/login": [login()], "/orders/cancel/shipment/awbs": [[200, { message: "Shipment(s) have been cancelled" }]] });
    await new ShiprocketProvider(config, f.fn).cancel("1234567890");
    expect(f.calls[1].body).toEqual({ awbs: ["1234567890"] });
  });
});

describe("TEST/MOCK shipping adapter", () => {
  const at = Date.parse("2026-12-16T06:00:00Z");

  it("is labelled, quotes no price, and refuses the test PIN code", async () => {
    const mock = new MockShippingProvider("400001", () => at);
    expect(mock.isMock).toBe(true);
    const s = await mock.checkServiceability({ deliveryPincode: "400070", parcel, cod: false, declaredValue: 100 });
    expect(s).toMatchObject({ serviceable: true, recommendedCourierId: "mock-1" });
    if (!s.serviceable) throw new Error("expected serviceable");
    expect(s.couriers[0]).toMatchObject({ courierName: "TEST/MOCK courier", rate: null, etaDays: 2, estimatedDelivery: "2026-12-18" });
    expect(await mock.checkServiceability({ deliveryPincode: "999999", parcel, cod: false, declaredValue: 100 })).toEqual({ serviceable: false });
  });

  it("gives longer estimates further from the pickup PIN code", async () => {
    const mock = new MockShippingProvider("400001", () => at);
    const eta = async (pin: string) => {
      const s = await mock.checkServiceability({ deliveryPincode: pin, parcel, cod: false, declaredValue: 100 });
      return s.serviceable ? s.couriers[0].etaDays : null;
    };
    expect([await eta("400070"), await eta("411001"), await eta("560001")]).toEqual([2, 4, 6]);
  });

  it("issues AWBs that carry their time, and tracks through a labelled journey", async () => {
    let now = at;
    const mock = new MockShippingProvider("400001", () => now);
    const { awb, courierName } = await mock.assignAwb();
    expect(awb).toMatch(/^MOCK/);
    expect(courierName).toContain("TEST/MOCK");
    expect(mockIssuedAt(awb)).toBe(at);

    expect((await mock.track(awb)).status).toBe("pickup_scheduled");
    now = at + 20 * 3_600_000;
    const moving = await mock.track(awb);
    expect(moving.status).toBe("in_transit");
    expect(moving.events.map((e) => e.status)).toEqual(["in_transit", "picked_up", "pickup_scheduled"]);
    expect(moving.events.every((e) => e.activity.startsWith("TEST/MOCK"))).toBe(true);
    expect(moving.trackingUrl).toBeNull();
    now = at + 50 * 3_600_000;
    const done = await mock.track(awb);
    expect(done.status).toBe("delivered");
    expect(done.deliveredAt).toBe(new Date(at + 44 * 3_600_000).toISOString());
  });

  it("refuses AWBs it did not issue", async () => {
    const mock = new MockShippingProvider();
    expect(((await mock.track("1234567890").catch((e: unknown) => e)) as ShippingError).reason).toBe("not_found");
  });
});

describe("getShipping", () => {
  const keys = [
    "SHIPPING_PROVIDER",
    "SHIPROCKET_EMAIL",
    "SHIPROCKET_PASSWORD",
    "SHIPROCKET_PICKUP_LOCATION",
    "SHIPPING_PICKUP_PINCODE",
    "SHIPPING_ITEM_WEIGHT_GRAMS",
    "SHIPPING_PARCEL_CM",
    "VERCEL_ENV",
  ];
  const full = {
    SHIPROCKET_EMAIL: "api-user@example.com",
    SHIPROCKET_PASSWORD: "x",
    SHIPROCKET_PICKUP_LOCATION: "Warehouse",
    SHIPPING_PICKUP_PINCODE: "400001",
    SHIPPING_ITEM_WEIGHT_GRAMS: "400",
    SHIPPING_PARCEL_CM: "30x25x5",
  };

  async function load(env: Record<string, string>) {
    vi.resetModules();
    for (const k of keys) vi.stubEnv(k, env[k] ?? "");
    return (await import("@/services/shipping")).getShipping();
  }

  afterEach(() => vi.unstubAllEnvs());

  it("uses Shiprocket when every value is set", async () => {
    const s = await load(full);
    expect(s?.provider.name).toBe("shiprocket");
    expect(s?.parcelFor(3)).toEqual({ weightGrams: 1200, lengthCm: 30, breadthCm: 25, heightCm: 5 });
  });

  it("uses nothing when a Shiprocket value is missing and the mock is off", async () => {
    expect(await load({ ...full, SHIPPING_PARCEL_CM: "" })).toBeNull();
  });

  it("uses the labelled mock only when asked and not in production", async () => {
    const s = await load({ SHIPPING_PROVIDER: "mock" });
    expect(s?.provider.isMock).toBe(true);
    expect(s?.parcelFor(1)).toEqual({ weightGrams: 500, lengthCm: 30, breadthCm: 25, heightCm: 5 });
    expect(await load({ SHIPPING_PROVIDER: "mock", VERCEL_ENV: "production" })).toBeNull();
  });

  it("prefers Shiprocket over the mock when both are set", async () => {
    expect((await load({ ...full, SHIPPING_PROVIDER: "mock" }))?.provider.name).toBe("shiprocket");
  });
});

function newShipment(): NewShipment {
  return {
    orderNumber: "IK-2026-000123",
    orderedAt: new Date("2026-12-16T10:00:00Z"),
    address: {
      name: "Arjun Mehta Rao",
      phone: "+919876543210",
      email: "buyer@example.com",
      line1: "12 Hill Road",
      line2: "Flat 4",
      city: "Bengaluru",
      state: "Karnataka",
      pincode: "560001",
    },
    items: [{ sku: "LS-M-BLU", name: "Linen Shirt", units: 2, unitPrice: 149_950 }],
    paymentMethod: "prepaid",
    subTotal: 299_900,
    discount: 0,
    shippingCharged: 0,
    parcel,
  };
}

describe("Shiprocket webhook", () => {
  it("reads the AWB, status, dates and scans", async () => {
    const { parseShiprocketWebhook } = await import("@/features/shipping/shiprocket-webhook");
    expect(
      parseShiprocketWebhook({
        awb: 19041211125783,
        courier_name: "Courier A",
        current_status: "IN TRANSIT",
        shipment_status: "OUT FOR DELIVERY",
        current_timestamp: "23 05 2026 11:43:52",
        etd: "2026-12-19 18:00:00",
        delivered_date: "",
        scans: [
          { date: "2026-12-19 09:00:00", activity: "Out for delivery", location: "Pune", "sr-status-label": "OUT FOR DELIVERY" },
          { date: "", activity: "No date" },
          "junk",
        ],
        extra_field: { ignored: true },
      }),
    ).toEqual({
      awb: "19041211125783",
      tracking: {
        status: "out_for_delivery",
        courierName: "Courier A",
        estimatedDelivery: "2026-12-19",
        deliveredAt: null,
        events: [{ at: "2026-12-19T03:30:00.000Z", status: "out_for_delivery", activity: "Out for delivery", location: "Pune" }],
      },
    });
  });

  it("falls back to the order status label, and ignores bodies without a usable AWB", async () => {
    const { parseShiprocketWebhook } = await import("@/features/shipping/shiprocket-webhook");
    expect(parseShiprocketWebhook({ awb: "AWB123", current_status: "DELIVERED", scans: null })?.tracking.status).toBe("delivered");
    expect(parseShiprocketWebhook({ awb: "AWB123", shipment_status: "Delayed" })?.tracking.status).toBeNull();
    expect(parseShiprocketWebhook({ awb: "../../etc" })).toBeNull();
    expect(parseShiprocketWebhook({})).toBeNull();
    expect(parseShiprocketWebhook(null)).toBeNull();
    expect(parseShiprocketWebhook("text")).toBeNull();
  });
});
