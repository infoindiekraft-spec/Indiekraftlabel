import type { Paise } from "@/lib/money";

/** What the cart stores: a variant and a quantity. Nothing about price. */
export type CartItemRef = { variantId: string; quantity: number };

/** Server-side facts about a variant, read fresh for every cart view. */
export type CartVariantDetails = {
  variantId: string;
  productId: string;
  productSlug: string;
  name: string;
  size: string;
  colour: string;
  /** Null when the product has no price (cannot be bought). */
  unitPrice: Paise | null;
  mrp: Paise | null;
  available: number;
  image: { src: string; alt: string } | null;
  isSample: boolean;
};

export type CartVariantOption = { variantId: string; size: string; colour: string; available: number };

export type CartLineStatus = "ok" | "insufficient" | "sold-out" | "unavailable";

export type CartLineView = {
  variantId: string;
  productSlug: string | null;
  name: string;
  size: string;
  colour: string;
  image: { src: string; alt: string } | null;
  unitPrice: Paise | null;
  mrp: Paise | null;
  quantity: number;
  available: number;
  /** unitPrice × quantity for lines that can be bought, else 0. */
  lineTotal: Paise;
  status: CartLineStatus;
  isSample: boolean;
  /** Other variants of the same product, for changing size or colour in the cart. */
  options: CartVariantOption[];
};

export type CouponError = "invalid" | "expired" | "exhausted" | "used" | "min_cart";

/** Result of checking a coupon code against a subtotal (database function evaluate_coupon). */
export type CouponEvaluation = { code: string; discount: Paise; error: CouponError | null; minCart: Paise };

/** The coupon saved on a cart. It stays on the cart when it stops applying, with the reason. */
export type CartCouponView = { code: string; applied: boolean; discount: Paise; message: string | null };

export type CartView = {
  lines: CartLineView[];
  itemCount: number;
  /** Sum of line totals for lines that can be bought. */
  subtotal: Paise;
  coupon: CartCouponView | null;
  /** Coupon discount; 0 when no coupon applies. */
  discount: Paise;
  shipping: Paise;
  /** GST on goods and shipping; already inside `total` when `taxInclusive`. */
  tax: Paise;
  taxInclusive: boolean;
  /** subtotal − discount + shipping (+ tax when prices exclude GST). */
  total: Paise;
  /** Amount still needed for free shipping, when a threshold is set and not yet reached. */
  freeShippingRemaining: Paise | null;
  /** True when any line must be fixed before checkout. */
  hasIssues: boolean;
};

export type CartActionResult = { ok: true; cart: CartView } | { ok: false; cart: CartView; message: string };
