import "server-only";
import { randomBytes } from "node:crypto";
import {
  ShippingError,
  type AssignedAwb,
  type CreatedShipment,
  type Serviceability,
  type ServiceabilityQuery,
  type ShipmentStatus,
  type ShippingProvider,
  type Tracking,
} from "./types";

/**
 * TEST/MOCK shipping adapter for local development and automated tests when no Shiprocket account
 * is connected. Nothing it returns is real: no courier is booked and its tracking is made up from
 * the time since the AWB was issued. Every courier name, AWB and tracking event carries the
 * "TEST/MOCK" label so it can never pass for live tracking. Never used on a production deployment
 * (see getShippingProvider).
 *
 * Fixed behaviour for tests:
 * - PIN code 999999 is not serviceable;
 * - delivery takes 2 days within the pickup PIN's first three digits, 4 within its first digit,
 *   6 elsewhere;
 * - no prices: the mock quotes no courier rate.
 */
export const MOCK_LABEL = "TEST/MOCK";
export const MOCK_UNSERVICEABLE_PINCODE = "999999";
const COURIER_NAME = `${MOCK_LABEL} courier`;

/** Mock journey: hours after the AWB is issued at which each status starts. */
const JOURNEY: [number, ShipmentStatus, string][] = [
  [0, "pickup_scheduled", "Pickup scheduled"],
  [6, "picked_up", "Picked up from the store"],
  [12, "in_transit", "In transit"],
  [40, "out_for_delivery", "Out for delivery"],
  [44, "delivered", "Delivered"],
];

export class MockShippingProvider implements ShippingProvider {
  readonly name = "mock" as const;
  readonly isMock = true;

  constructor(
    private readonly pickupPincode = "110001",
    private readonly now: () => number = Date.now,
  ) {}

  async checkServiceability(query: ServiceabilityQuery): Promise<Serviceability> {
    if (!/^[1-9][0-9]{5}$/.test(query.deliveryPincode) || query.deliveryPincode === MOCK_UNSERVICEABLE_PINCODE) {
      return { serviceable: false };
    }
    const days = mockEtaDays(this.pickupPincode, query.deliveryPincode);
    return {
      serviceable: true,
      couriers: [
        {
          courierId: "mock-1",
          courierName: COURIER_NAME,
          rate: null,
          codCharge: null,
          etaDays: days,
          estimatedDelivery: addDays(this.now(), days),
          codAvailable: true,
        },
      ],
      recommendedCourierId: "mock-1",
    };
  }

  async createShipment(): Promise<CreatedShipment> {
    const id = randomBytes(6).toString("hex");
    return { providerOrderId: `MOCK-ORDER-${id}`, providerShipmentId: `MOCK-SHIP-${id}` };
  }

  /** The AWB carries its issue time, so tracking needs no stored state. */
  async assignAwb(): Promise<AssignedAwb> {
    const issued = Math.floor(this.now() / 1000).toString(36).toUpperCase();
    return { awb: `MOCK${issued}${randomBytes(2).toString("hex").toUpperCase()}`, courierId: "mock-1", courierName: COURIER_NAME };
  }

  async requestPickup(): Promise<{ pickupDate: string | null }> {
    return { pickupDate: addDays(this.now(), 0) };
  }

  async track(awb: string): Promise<Tracking> {
    const issuedAt = mockIssuedAt(awb);
    if (issuedAt === null) throw new ShippingError("not_found", "Mock track: not a mock AWB");
    const hours = (this.now() - issuedAt) / 3_600_000;
    const reached = JOURNEY.filter(([h]) => hours >= h);
    const events = reached
      .map(([h, status, words]) => ({
        at: new Date(issuedAt + h * 3_600_000).toISOString(),
        status,
        activity: `${MOCK_LABEL}: ${words}`,
        location: null,
      }))
      .reverse();
    const status = reached.at(-1)?.[1] ?? "created";
    return {
      status,
      courierName: COURIER_NAME,
      estimatedDelivery: addDays(issuedAt, 2),
      deliveredAt: status === "delivered" ? events[0].at : null,
      trackingUrl: null,
      events,
    };
  }

  async cancel(awb: string): Promise<void> {
    if (mockIssuedAt(awb) === null) throw new ShippingError("not_found", "Mock cancel: not a mock AWB");
  }
}

export function mockEtaDays(pickup: string, delivery: string) {
  if (pickup.slice(0, 3) === delivery.slice(0, 3)) return 2;
  if (pickup[0] === delivery[0]) return 4;
  return 6;
}

/** Issue time (ms) encoded in a mock AWB, or null when it is not one. */
export function mockIssuedAt(awb: string): number | null {
  const m = /^MOCK([0-9A-Z]+)[0-9A-F]{4}$/.exec(awb);
  if (!m) return null;
  const seconds = Number.parseInt(m[1], 36);
  return Number.isFinite(seconds) ? seconds * 1000 : null;
}

function addDays(fromMs: number, days: number) {
  // Calendar date in India time.
  return new Date(fromMs + 330 * 60 * 1000 + days * 86_400_000).toISOString().slice(0, 10);
}
