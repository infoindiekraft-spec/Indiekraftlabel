import "server-only";
import { inDeliveryArea } from "@/lib/delivery-area";
import { getShipping, type Serviceability, type ShippingSetup } from "@/services/shipping";

/** What the store can say about delivering to a PIN code. */
export type DeliveryCheck =
  /** In the delivery area, but no shipping provider is connected to quote a date. */
  | { status: "off" }
  /** The provider could not be asked just now: say nothing, and never block an order. */
  | { status: "unknown"; pincode: string }
  | { status: "unserviceable"; pincode: string }
  | {
      status: "serviceable";
      pincode: string;
      /** Expected delivery date (YYYY-MM-DD), when the provider quoted one. */
      estimatedDelivery: string | null;
      /** The answer came from the TEST/MOCK adapter. */
      isMock: boolean;
    };

export const PINCODE = /^[1-9][0-9]{5}$/;

const CACHE_MS = 30 * 60 * 1000;
const CACHE_MAX = 500;
// Per server instance. Serviceability changes rarely; this keeps repeated checks of the same PIN
// (product page, then checkout) to one provider call and protects the provider's rate limit.
const cache = new Map<string, { at: number; value: Serviceability }>();

/** Test hook. */
export function clearDeliveryCache() {
  cache.clear();
}

/**
 * Refuses PIN codes outside the store's delivery area, then asks the shipping provider whether it delivers `units` items worth `value` paise to a PIN code,
 * and picks the estimate to show: the provider's recommended courier (the one a shipment gets
 * when staff do not choose), otherwise the slowest quoted courier, so the date is not optimistic.
 */
export async function checkDelivery(
  input: { pincode: string; units: number; value: number },
  setup: ShippingSetup | null = getShipping(),
  now: () => number = Date.now,
): Promise<DeliveryCheck> {
  const pincode = input.pincode;
  // The store's own delivery area applies whether or not a courier is connected.
  if (!PINCODE.test(pincode) || !inDeliveryArea(pincode)) return { status: "unserviceable", pincode };
  if (!setup) return { status: "off" };
  const units = Math.min(Math.max(1, Math.floor(input.units)), 50);
  // Declared value only affects insurance and COD limits; bucket it so the cache stays useful.
  const value = Math.max(50_000, Math.ceil(input.value / 50_000) * 50_000);
  const key = `${setup.provider.name}:${pincode}:${units}:${value}`;

  let result = cache.get(key);
  if (!result || now() - result.at > CACHE_MS) {
    try {
      const answer = await setup.provider.checkServiceability({
        deliveryPincode: pincode,
        parcel: setup.parcelFor(units),
        cod: false,
        declaredValue: value,
      });
      result = { at: now(), value: answer };
      if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
      cache.set(key, result);
    } catch (e) {
      console.error("[shipping] serviceability failed", e instanceof Error ? e.message : "unknown error");
      return { status: "unknown", pincode };
    }
  }

  const s = result.value;
  if (!s.serviceable) return { status: "unserviceable", pincode };
  const chosen = s.couriers.find((c) => c.courierId === s.recommendedCourierId);
  const dates = s.couriers.map((c) => courierDate(c, now())).filter((d): d is string => d !== null);
  const estimatedDelivery = (chosen ? courierDate(chosen, now()) : null) ?? (dates.length ? dates.sort().at(-1)! : null);
  return { status: "serviceable", pincode, estimatedDelivery, isMock: setup.provider.isMock };
}

function courierDate(c: { estimatedDelivery: string | null; etaDays: number | null }, now: number): string | null {
  if (c.estimatedDelivery) return c.estimatedDelivery;
  if (c.etaDays === null) return null;
  return new Date(now + 330 * 60 * 1000 + c.etaDays * 86_400_000).toISOString().slice(0, 10);
}

/** "Fri, 19 Dec" for a YYYY-MM-DD date. */
export function deliveryDateLabel(date: string) {
  return new Date(`${date}T12:00:00+05:30`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  });
}
