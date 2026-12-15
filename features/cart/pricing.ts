import type { CartItemRef, CartLineView, CartVariantDetails, CartVariantOption, CartView } from "@/types/cart";

export const MAX_LINE_QUANTITY = 10;

export const LINE_MESSAGES: Record<Exclude<CartLineView["status"], "ok">, string> = {
  insufficient: "Only a few left: reduce the quantity to continue.",
  "sold-out": "Sold out: remove it or choose another size.",
  unavailable: "No longer available: please remove it.",
};

/**
 * Prices a cart from server-side variant details. Client-supplied prices never enter here.
 * Lines whose variant is missing (product unpublished, variant disabled) are kept so the
 * customer sees what happened, but they add nothing to the subtotal.
 */
export function priceCart(
  items: CartItemRef[],
  details: Map<string, CartVariantDetails>,
  options: Map<string, CartVariantOption[]> = new Map(),
): CartView {
  const lines: CartLineView[] = items.map((item) => {
    const d = details.get(item.variantId);
    if (!d) {
      return {
        variantId: item.variantId,
        productSlug: null,
        name: "Item no longer available",
        size: "",
        colour: "",
        image: null,
        unitPrice: null,
        mrp: null,
        quantity: item.quantity,
        available: 0,
        lineTotal: 0,
        status: "unavailable",
        isSample: false,
        options: [],
      };
    }
    const status: CartLineView["status"] =
      d.unitPrice === null ? "unavailable" : d.available <= 0 ? "sold-out" : item.quantity > d.available ? "insufficient" : "ok";
    return {
      variantId: d.variantId,
      productSlug: d.productSlug,
      name: d.name,
      size: d.size,
      colour: d.colour,
      image: d.image,
      unitPrice: d.unitPrice,
      mrp: d.mrp,
      quantity: item.quantity,
      available: d.available,
      lineTotal: status === "ok" || status === "insufficient" ? d.unitPrice! * item.quantity : 0,
      status,
      isSample: d.isSample,
      options: options.get(d.productId) ?? [],
    };
  });
  const subtotal = lines.reduce((sum, l) => sum + l.lineTotal, 0);
  return {
    lines,
    itemCount: lines.reduce((n, l) => n + l.quantity, 0),
    subtotal,
    coupon: null,
    discount: 0,
    shipping: 0,
    tax: 0,
    taxInclusive: true,
    total: subtotal,
    freeShippingRemaining: null,
    hasIssues: lines.some((l) => l.status !== "ok"),
  };
}

export const EMPTY_CART: CartView = {
  lines: [],
  itemCount: 0,
  subtotal: 0,
  coupon: null,
  discount: 0,
  shipping: 0,
  tax: 0,
  taxInclusive: true,
  total: 0,
  freeShippingRemaining: null,
  hasIssues: false,
};
