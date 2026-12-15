import { formatINR } from "@/lib/money";
import type { CartView, CouponError, CouponEvaluation } from "@/types/cart";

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

/** Puts a coupon evaluation onto a priced cart. Discount never exceeds the subtotal. */
export function withCoupon(cart: CartView, evaluation: CouponEvaluation | null): CartView {
  if (!evaluation) return { ...cart, coupon: null, discount: 0, total: cart.subtotal };
  const discount = evaluation.error ? 0 : Math.min(evaluation.discount, cart.subtotal);
  return {
    ...cart,
    coupon: {
      code: evaluation.code,
      applied: !evaluation.error,
      discount,
      message: evaluation.error ? couponMessage(evaluation.error, evaluation.minCart, cart.subtotal) : null,
    },
    discount,
    total: cart.subtotal - discount,
  };
}
