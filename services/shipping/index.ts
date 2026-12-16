import "server-only";
import { optionalServerEnv } from "@/lib/env.server";
import { MockShippingProvider } from "./mock";
import { ShiprocketProvider } from "./shiprocket";
import type { Parcel, ShippingProvider } from "./types";

export type * from "./types";
export { ShippingError } from "./types";
export { MOCK_LABEL } from "./mock";

/** Packing values the mock uses when the owner has set none. Test data only, never sent to a courier. */
const MOCK_ITEM_WEIGHT_GRAMS = 500;
const MOCK_PARCEL_CM = "30x25x5";

export type ShippingSetup = {
  provider: ShippingProvider;
  /** Parcel for a number of items: their packed weight in the configured box. */
  parcelFor(units: number): Parcel;
};

/**
 * The shipping provider for this deployment:
 * - Shiprocket when its API user, pickup location, pickup PIN code, item weight and box size are
 *   all set;
 * - otherwise the labelled TEST/MOCK adapter, only when SHIPPING_PROVIDER=mock and not on a Vercel
 *   production deployment;
 * - otherwise none (pages say delivery estimates are not available yet).
 */
export function getShipping(): ShippingSetup | null {
  const email = optionalServerEnv("SHIPROCKET_EMAIL");
  const password = optionalServerEnv("SHIPROCKET_PASSWORD");
  const pickupLocation = optionalServerEnv("SHIPROCKET_PICKUP_LOCATION");
  const pickupPincode = optionalServerEnv("SHIPPING_PICKUP_PINCODE");
  const itemWeight = optionalServerEnv("SHIPPING_ITEM_WEIGHT_GRAMS");
  const box = optionalServerEnv("SHIPPING_PARCEL_CM");

  if (email && password && pickupLocation && pickupPincode && itemWeight && box) {
    return {
      provider: new ShiprocketProvider({ email, password, pickupLocation, pickupPincode }),
      parcelFor: (units) => parcel(units, itemWeight, box),
    };
  }
  if (optionalServerEnv("SHIPPING_PROVIDER") === "mock" && optionalServerEnv("VERCEL_ENV") !== "production") {
    return {
      provider: new MockShippingProvider(pickupPincode ?? undefined),
      parcelFor: (units) => parcel(units, itemWeight ?? MOCK_ITEM_WEIGHT_GRAMS, box ?? MOCK_PARCEL_CM),
    };
  }
  return null;
}

export function parcel(units: number, itemWeightGrams: number, box: string): Parcel {
  const [lengthCm, breadthCm, heightCm] = box.split("x").map(Number);
  return { weightGrams: Math.max(1, units) * itemWeightGrams, lengthCm, breadthCm, heightCm };
}
