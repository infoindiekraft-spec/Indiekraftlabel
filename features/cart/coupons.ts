import { formatINR } from "@/lib/money";
import type { CartView, CouponError, CouponEvaluation } from "@/types/cart";
import { computeTotals, type TaxSettings } from "./totals";

/** Codes are 3–32 letters, digits, hyphens or underscores; matching ignores case. */
const CODE = /^[A-Za-z0-9_-]{3,32}$/;

export function normaliseCouponCode(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const code = input.trim().toUpperCase();
  return CODE.test(code) ? code : null;
}

export function couponMessage(error: CouponError, minCart: number, subtotal: number): string {
  switch (error) {
    case "invalid":
      return "This code isn't valid.";
    case "expired":
      return "This code has expired.";
    case "exhausted":
      return "This code is no longer available.";
    case "used":
      return "You've already used this code.";
    case "min_cart":
      return subtotal > 0 && minCart > subtotal
        ? `Add ${formatINR(minCart - subtotal)} more to use this code (minimum ${formatINR(minCart)}).`
        : "Add items to your cart to use this code.";
  }
}

/**
 * Completes a priced cart: applies the coupon evaluation (if any), then works out shipping,
 * GST and the total with the store's tax settings. Only lines that can be bought count.
 */
export function finaliseCart(cart: CartView, evaluation: CouponEvaluation | null, settings: TaxSettings): CartView {
  const couponDiscount = evaluation && !evaluation.error ? Math.min(evaluation.discount, cart.subtotal) : 0;
  const totals = computeTotals(
    cart.lines
      .filter((l) => l.lineTotal > 0)
      .map((l) => ({ key: l.variantId, lineTotal: l.lineTotal, quantity: l.quantity })),
    couponDiscount,
    settings,
  );
  return {
    ...cart,
    coupon: evaluation
      ? {
          code: evaluation.code,
          applied: !evaluation.error,
          discount: totals.discount,
          message: evaluation.error ? couponMessage(evaluation.error, evaluation.minCart, cart.subtotal) : null,
        }
      : null,
    discount: totals.discount,
    shipping: totals.shipping,
    tax: totals.tax,
    taxInclusive: totals.taxInclusive,
    total: totals.total,
    freeShippingRemaining: totals.freeShippingRemaining,
  };
}
