import "server-only";
import { shiprocketStatus } from "./shiprocket-status";
import {
  ShippingError,
  type AssignedAwb,
  type CourierOption,
  type CreatedShipment,
  type NewShipment,
  type Serviceability,
  type ServiceabilityQuery,
  type ShippingProvider,
  type Tracking,
  type TrackingEvent,
} from "./types";

/**
 * Shiprocket adapter over its REST API v1 (no SDK; only the calls we need).
 *
 * Built from the request and response types of Shiprocket's API v1 OpenAPI spec, as published in
 * the Shiprocket-generated TypeScript SDK, because Shiprocket's documentation site could not be
 * reached from the build environment. Not yet tried against a live account.
 */
export const SHIPROCKET_API = "https://apiv2.shiprocket.in/v1/external";

/**
 * Shiprocket states no token lifetime in the spec. Tokens are reused for at most this long and
 * renewed at once when a call answers 401.
 */
const TOKEN_REUSE_MS = 24 * 60 * 60 * 1000;

export type ShiprocketConfig = {
  /** Email and password of an API user (Shiprocket: Settings › API › Configure), not the main login. */
  email: string;
  password: string;
  /** Nickname of a pickup address already saved in the Shiprocket account. */
  pickupLocation: string;
  pickupPincode: string;
};

type TokenEntry = { token: string; expiresAt: number };
// Per server instance, keyed by API user. A cold start logs in again.
const tokens = new Map<string, TokenEntry>();
const logins = new Map<string, Promise<string>>();

/** Test hook: forget cached tokens. */
export function resetShiprocketTokens() {
  tokens.clear();
  logins.clear();
}

type Fetch = typeof fetch;

export class ShiprocketProvider implements ShippingProvider {
  readonly name = "shiprocket" as const;
  readonly isMock = false;

  constructor(
    private readonly config: ShiprocketConfig,
    private readonly fetchImpl: Fetch = fetch,
    private readonly now: () => number = Date.now,
  ) {}

  // ---------------------------------------------------------------- auth

  private async token(): Promise<string> {
    const cached = tokens.get(this.config.email);
    if (cached && cached.expiresAt > this.now()) return cached.token;
    // One login at a time per API user, even with many requests waiting.
    let pending = logins.get(this.config.email);
    if (!pending) {
      pending = this.login().finally(() => logins.delete(this.config.email));
      logins.set(this.config.email, pending);
    }
    return pending;
  }

  private async login(): Promise<string> {
    const res = await this.send("POST", "/auth/login", { email: this.config.email, password: this.config.password }, null);
    const json = (await res.json().catch(() => null)) as { token?: unknown } | null;
    if (!res.ok) {
      throw new ShippingError(
        res.status === 429 ? "rate_limited" : res.status >= 500 ? "unavailable" : "auth",
        `Shiprocket login: ${res.status}`,
        res.status,
      );
    }
    if (typeof json?.token !== "string" || !json.token) {
      throw new ShippingError("auth", "Shiprocket login: no token in the answer", res.status);
    }
    tokens.set(this.config.email, { token: json.token, expiresAt: this.now() + TOKEN_REUSE_MS });
    return json.token;
  }

  // ---------------------------------------------------------------- transport

  private send(method: "GET" | "POST", path: string, body: unknown, token: string | null): Promise<Response> {
    return this.fetchImpl(`${SHIPROCKET_API}${path}`, {
      method,
      headers: {
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    }).catch((e: unknown) => {
      // Network failure or timeout. The error text can hold the URL only; no credentials.
      throw new ShippingError("unavailable", `Shiprocket ${method} ${path}: ${e instanceof Error ? e.name : "network error"}`);
    });
  }

  /**
   * Calls the API with the cached token, logging in again once on 401. Reads (GET) retry once more
   * on 5xx or network errors; writes are not retried, because Shiprocket gives no idempotency key.
   * Provider messages go to the error only as a status code: they can echo addresses and phone
   * numbers.
   */
  private async request<T>(method: "GET" | "POST", path: string, body?: unknown, okStatuses: number[] = []): Promise<{ status: number; json: T }> {
    const attempts = method === "GET" ? 2 : 1;
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.once<T>(method, path, body, okStatuses);
      } catch (e) {
        const retryable = e instanceof ShippingError && e.reason === "unavailable";
        if (attempt >= attempts || !retryable) throw e;
        await new Promise((r) => setTimeout(r, 400));
      }
    }
  }

  private async once<T>(method: "GET" | "POST", path: string, body: unknown, okStatuses: number[]): Promise<{ status: number; json: T }> {
    let res = await this.send(method, path, body, await this.token());
    if (res.status === 401) {
      tokens.delete(this.config.email);
      res = await this.send(method, path, body, await this.token());
    }
    const json = (await res.json().catch(() => null)) as T;
    if (res.ok || okStatuses.includes(res.status)) return { status: res.status, json };
    const reason =
      res.status === 401 || res.status === 403
        ? "auth"
        : res.status === 429
          ? "rate_limited"
          : res.status === 404
            ? "not_found"
            : res.status >= 500
              ? "unavailable"
              : "rejected";
    throw new ShippingError(reason, `Shiprocket ${method} ${path.split("?")[0]}: ${res.status}`, res.status);
  }

  // ---------------------------------------------------------------- calls

  async checkServiceability(query: ServiceabilityQuery): Promise<Serviceability> {
    const params = new URLSearchParams({
      pickup_postcode: this.config.pickupPincode,
      delivery_postcode: query.deliveryPincode,
      weight: kg(query.parcel.weightGrams),
      length: String(query.parcel.lengthCm),
      breadth: String(query.parcel.breadthCm),
      height: String(query.parcel.heightCm),
      cod: query.cod ? "1" : "0",
      declared_value: String(Math.max(1, Math.ceil(query.declaredValue / 100))),
    });
    // 404 is Shiprocket's "No Courier Serviceable" answer, not an error.
    const { status, json } = await this.request<SrServiceability>("GET", `/courier/serviceability/?${params}`, undefined, [404]);
    const list = status === 404 ? [] : (json?.data?.available_courier_companies ?? []);
    const couriers = list.filter((c) => c && !c.blocked && c.courier_company_id != null).map(toCourierOption);
    if (couriers.length === 0) return { serviceable: false };
    const recommended = String(json?.data?.recommended_courier_company_id ?? json?.data?.shiprocket_recommended_courier_id ?? "");
    return {
      serviceable: true,
      couriers,
      recommendedCourierId: couriers.some((c) => c.courierId === recommended) ? recommended : null,
    };
  }

  async createShipment(input: NewShipment): Promise<CreatedShipment> {
    const a = input.address;
    const [first, ...rest] = a.name.trim().split(/\s+/);
    const { json } = await this.request<SrCreatedOrder>("POST", "/orders/create/adhoc", {
      order_id: input.orderNumber,
      order_date: istDateTime(input.orderedAt),
      pickup_location: this.config.pickupLocation,
      billing_customer_name: first,
      billing_last_name: rest.join(" "),
      billing_address: a.line1,
      billing_address_2: a.line2 ?? undefined,
      billing_city: a.city.slice(0, 30),
      billing_state: a.state,
      billing_country: "India",
      billing_pincode: a.pincode,
      billing_email: a.email,
      billing_phone: indianMobile(a.phone),
      shipping_is_billing: true,
      order_items: input.items.map((i) => ({
        name: i.name.slice(0, 200),
        sku: i.sku.slice(0, 50),
        units: i.units,
        selling_price: rupees(i.unitPrice),
      })),
      payment_method: input.paymentMethod === "cod" ? "COD" : "Prepaid",
      sub_total: rupees(input.subTotal),
      ...(input.discount > 0 ? { total_discount: rupees(input.discount) } : {}),
      shipping_charges: rupees(input.shippingCharged),
      weight: Number(kg(input.parcel.weightGrams)),
      length: input.parcel.lengthCm,
      breadth: input.parcel.breadthCm,
      height: input.parcel.heightCm,
    });
    if (json?.order_id == null || json?.shipment_id == null) {
      throw new ShippingError("rejected", "Shiprocket create order: no order or shipment id in the answer");
    }
    return { providerOrderId: String(json.order_id), providerShipmentId: String(json.shipment_id) };
  }

  async assignAwb(providerShipmentId: string, courierId?: string): Promise<AssignedAwb> {
    const { json } = await this.request<SrAwb>("POST", "/courier/assign/awb", {
      shipment_id: Number(providerShipmentId),
      is_return: 0,
      ...(courierId ? { courier_id: Number(courierId) } : {}),
    });
    const data = json?.response?.data;
    if (json?.awb_assign_status !== 1 || !data?.awb_code) {
      throw new ShippingError("rejected", "Shiprocket assign AWB: not assigned");
    }
    return {
      awb: String(data.awb_code),
      courierId: data.courier_company_id != null ? String(data.courier_company_id) : null,
      courierName: data.courier_name || null,
    };
  }

  async requestPickup(providerShipmentId: string): Promise<{ pickupDate: string | null }> {
    const { json } = await this.request<SrPickup>("POST", "/courier/generate/pickup", { shipment_id: [Number(providerShipmentId)] });
    if (json?.pickup_status === 0) throw new ShippingError("rejected", "Shiprocket pickup: not booked");
    return { pickupDate: isoDate(json?.response?.pickup_scheduled_date ?? json?.Booked_date) };
  }

  async track(awb: string): Promise<Tracking> {
    const { json } = await this.request<SrTrack>("GET", `/courier/track/awb/${encodeURIComponent(awb)}`);
    const t = json?.tracking_data;
    const current = t?.shipment_track?.[0];
    const activities = t?.track_status === 1 ? (t.shipment_track_activities ?? []) : [];
    const events: TrackingEvent[] = activities.map((s) => ({
      at: isoDateTime(s.date),
      status: shiprocketStatus(s["sr-status-label"]) ?? shiprocketStatus(s.activity),
      activity: String(s.activity ?? s.status ?? "").slice(0, 300),
      location: s.location ? String(s.location).slice(0, 120) : null,
    }));
    const latestLabel = activities.find((s) => s["sr-status-label"] && s["sr-status-label"] !== "NA")?.["sr-status-label"];
    return {
      status: shiprocketStatus(latestLabel) ?? shiprocketStatus(current?.current_status),
      courierName: current?.courier_name || null,
      estimatedDelivery: isoDate(current?.edd ?? t?.etd),
      deliveredAt: isoDateTime(current?.delivered_date),
      trackingUrl: t?.track_url && /^https:\/\//.test(t.track_url) ? t.track_url : null,
      events,
    };
  }

  async cancel(awb: string): Promise<void> {
    await this.request("POST", "/orders/cancel/shipment/awbs", { awbs: [awb] });
  }
}

// ------------------------------------------------------------------ mapping helpers

function toCourierOption(c: SrCourier): CourierOption {
  const days = Number.parseInt(String(c.estimated_delivery_days ?? ""), 10);
  return {
    courierId: String(c.courier_company_id),
    courierName: String(c.courier_name ?? "Courier").slice(0, 80),
    rate: typeof c.rate === "number" && Number.isFinite(c.rate) ? Math.round(c.rate * 100) : null,
    codCharge: typeof c.cod_charges === "number" && Number.isFinite(c.cod_charges) ? Math.round(c.cod_charges * 100) : null,
    etaDays: Number.isFinite(days) && days > 0 ? days : null,
    estimatedDelivery: isoDate(c.etd),
    codAvailable: c.cod === 1 || c.cod === true,
  };
}

/** Grams to kilograms as Shiprocket expects (decimal string, at least 0.01). */
function kg(grams: number) {
  return String(Math.max(0.01, Math.round(grams) / 1000));
}

/** Paise to rupees with two decimals (Shiprocket amounts are rupees). */
function rupees(paise: number) {
  return Math.round(paise) / 100;
}

/** Shiprocket wants exactly 10 digits for an Indian phone. */
export function indianMobile(phone: string) {
  return phone.replace(/\D/g, "").slice(-10);
}

/** "YYYY-MM-DD HH:MM" in India time. */
export function istDateTime(d: Date) {
  const ist = new Date(d.getTime() + 330 * 60 * 1000).toISOString();
  return `${ist.slice(0, 10)} ${ist.slice(11, 16)}`;
}

/** Takes the date part of a "YYYY-MM-DD…" string, or parses other date text. Null when unusable. */
export function isoDate(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return null;
  // Text dates such as "Dec 20, 2026" have no time zone; read them as calendar dates.
  const d = new Date(parsed);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** "YYYY-MM-DD HH:MM:SS" (India time, as Shiprocket sends it) to an ISO timestamp. */
export function isoDateTime(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)/.exec(value.trim());
  if (!m) return null;
  const t = Date.parse(`${m[1]}T${m[2].length === 5 ? `${m[2]}:00` : m[2]}+05:30`);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

// ------------------------------------------------------------------ response shapes (only fields we read)

type SrCourier = {
  courier_company_id?: number | null;
  courier_name?: string;
  rate?: number | string;
  cod_charges?: number;
  etd?: string;
  estimated_delivery_days?: string | number;
  cod?: number | boolean;
  blocked?: number | boolean;
};

type SrServiceability = {
  status?: number;
  data?: {
    available_courier_companies?: SrCourier[];
    recommended_courier_company_id?: number | null;
    shiprocket_recommended_courier_id?: number | null;
  };
} | null;

type SrCreatedOrder = { order_id?: number; shipment_id?: number | null } | null;

type SrAwb = {
  awb_assign_status?: number;
  response?: { data?: { awb_code?: string; courier_company_id?: number; courier_name?: string } };
} | null;

type SrPickup = { pickup_status?: number; response?: { pickup_scheduled_date?: string }; Booked_date?: string } | null;

type SrTrack = {
  tracking_data?: {
    track_status?: 0 | 1;
    shipment_track?: { current_status?: string; courier_name?: string; edd?: string | null; delivered_date?: string | null }[];
    shipment_track_activities?: { date?: string | null; status?: string; activity?: string; location?: string; "sr-status-label"?: string }[];
    track_url?: string;
    etd?: string;
  };
} | null;
