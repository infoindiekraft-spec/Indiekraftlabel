"use server";

import { z } from "zod";
import { getTaxSettings } from "@/database/settings";
import { currentCart } from "@/features/cart/session";
import { isSupabaseConfigured } from "@/lib/env.public";
import { allow, clientKey } from "@/lib/rate-limit";
import { DELIVERY_AREA } from "@/lib/delivery-area";
import { formatINR } from "@/lib/money";
import { checkDelivery, deliveryDateLabel, type DeliveryCheck } from "./delivery";

const schema = z.object({
  pincode: z.string().trim().regex(/^[1-9][0-9]{5}$/, "Enter a valid 6-digit PIN code."),
  // Price of the product on the page, in paise. Only used to size the provider's quote.
  value: z.coerce.number().int().min(0).max(10_000_000).catch(0),
});

export type PincodeState =
  | { status: "idle" }
  | { status: "invalid"; message: string }
  | { status: "unavailable"; pincode: string; message: string }
  | { status: "unserviceable"; pincode: string; message: string }
  | { status: "serviceable"; pincode: string; message: string; shipping: string | null; isMock: boolean };

/** PIN check on the product page: whether we deliver there, when, and what shipping costs. */
export async function checkPincode(_prev: PincodeState, formData: FormData): Promise<PincodeState> {
  const parsed = schema.safeParse({ pincode: formData.get("pincode") ?? "", value: formData.get("value") ?? 0 });
  if (!parsed.success) {
    return { status: "invalid", message: parsed.error.issues[0]?.message ?? "Enter a valid PIN code." };
  }
  const { pincode, value } = parsed.data;
  if (!(await allowCheck())) {
    return { status: "unavailable", pincode, message: "Too many checks. Please wait a few minutes and try again." };
  }
  const check = await checkDelivery({ pincode, units: 1, value });
  return describe(check, pincode, await shippingLine());
}

export type CheckoutDelivery =
  | { status: "off" | "unknown" }
  | { status: "unserviceable"; pincode: string }
  | { status: "serviceable"; pincode: string; estimate: string | null; isMock: boolean };

/** Delivery estimate for the current cart to a PIN code (checkout). */
export async function checkCartDelivery(pincode: string): Promise<CheckoutDelivery> {
  if (typeof pincode !== "string" || !/^[1-9][0-9]{5}$/.test(pincode)) return { status: "unknown" };
  if (!isSupabaseConfigured() || !(await allowCheck())) return { status: "unknown" };
  const items = await (await currentCart()).items();
  const units = items.reduce((n, i) => n + i.quantity, 0);
  const check = await checkDelivery({ pincode, units, value: 0 });
  if (check.status === "off" || check.status === "unknown") return { status: check.status };
  if (check.status === "unserviceable") return { status: "unserviceable", pincode };
  return {
    status: "serviceable",
    pincode,
    estimate: check.estimatedDelivery ? deliveryDateLabel(check.estimatedDelivery) : null,
    isMock: check.isMock,
  };
}

function describe(check: DeliveryCheck, pincode: string, shipping: string | null): PincodeState {
  switch (check.status) {
    case "off":
      return {
        status: "serviceable",
        pincode,
        message: `Delivers to ${pincode}. ${DELIVERY_AREA.timeline}`,
        shipping,
        isMock: false,
      };
    case "unknown":
      return { status: "unavailable", pincode, message: `We couldn't check delivery to ${pincode} just now. Please try again in a minute.` };
    case "unserviceable":
      return { status: "unserviceable", pincode, message: `Sorry, we can't deliver to ${pincode} yet. We currently deliver across ${DELIVERY_AREA.name} only.` };
    case "serviceable":
      return {
        status: "serviceable",
        pincode,
        message: check.estimatedDelivery
          ? `Delivers to ${pincode}. Estimated delivery by ${deliveryDateLabel(check.estimatedDelivery)}.`
          : `Delivers to ${pincode}.`,
        shipping,
        isMock: check.isMock,
      };
  }
}

/** 30 PIN checks per 10 minutes per person (each can reach the shipping provider). */
async function allowCheck() {
  // Sample mode has no database for the limiter; the mock is the only provider there.
  if (!isSupabaseConfigured()) return true;
  return allow("pincode", await clientKey(), 30, 600);
}

/** The store's own shipping charge, from Admin › Settings. */
async function shippingLine(): Promise<string | null> {
  try {
    const s = await getTaxSettings();
    if (s.shippingFee === 0) return "Free shipping.";
    if (s.freeShippingMin !== null) return `Shipping ${formatINR(s.shippingFee)}, free on orders of ${formatINR(s.freeShippingMin)} or more.`;
    return `Shipping ${formatINR(s.shippingFee)}.`;
  } catch {
    return null;
  }
}
