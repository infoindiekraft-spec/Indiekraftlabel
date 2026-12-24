/**
 * Where Indiekraft delivers (owner, 2026-12-24): Bangalore only, dispatched within 2 business
 * days, delivery usually 3-4 business days. Bangalore city PIN codes start with 560.
 * To deliver further, add PIN prefixes here and update the shipping policy page.
 */
export const DELIVERY_AREA = {
  name: "Bangalore",
  pinPrefixes: ["560"],
  timeline: "Dispatched within 2 business days; delivery usually takes 3-4 business days.",
} as const;

export function inDeliveryArea(pincode: string): boolean {
  return DELIVERY_AREA.pinPrefixes.some((p) => pincode.startsWith(p));
}
