import { describe, expect, it } from "vitest";
import { couponMessage, finaliseCart, normaliseCouponCode } from "@/features/cart/coupons";
import type { TaxSettings } from "@/features/cart/totals";
import { EMPTY_CART } from "@/features/cart/pricing";
import type { CartView } from "@/types/cart";

const line = (lineTotal: number): CartView["lines"][number] => ({
  variantId: "v1",
  productSlug: "p",
  name: "P",
  size: "M",
  colour: "Black",
  image: null,
  unitPrice: lineTotal,
  mrp: lineTotal,
  quantity: 1,
  available: 5,
  lineTotal,
  status: "ok",
  isSample: false,
  options: [],
});
const cart = (subtotal: number): CartView => ({ ...EMPTY_CART, lines: [line(subtotal)], itemCount: 1, subtotal, total: subtotal });
const settings: TaxSettings = {
  pricesIncludeGst: true,
  gstLowRateBp: 500,
  gstHighRateBp: 1800,
  gstThreshold: 250000,
  shippingFee: 0,
  freeShippingMin: null,
};
const withCoupon = (c: CartView, e: Parameters<typeof finaliseCart>[1]) => finaliseCart(c, e, settings);

describe("normaliseCouponCode", () => {
  it("trims and upper-cases valid codes", () => {
    expect(normaliseCouponCode("  welcome-10 ")).toBe("WELCOME-10");
  });
  it("rejects malformed input", () => {
    for (const bad of ["", "ab", "a".repeat(33), "SAVE 10", "DROP;TABLE", 42, null, undefined]) {
      expect(normaliseCouponCode(bad)).toBeNull();
    }
  });
});

describe("couponMessage", () => {
  it("says how much more is needed for the minimum", () => {
    expect(couponMessage("min_cart", 150000, 100000)).toBe("Add ₹500 more to use this code (minimum ₹1,500).");
  });
  it("gives one answer for unknown, inactive and future codes", () => {
    expect(couponMessage("invalid", 0, 0)).toBe("This code isn't valid.");
  });
});

describe("finaliseCart", () => {
  it("applies the discount to the total", () => {
    const view = withCoupon(cart(200000), { code: "SAVE", discount: 20000, error: null, minCart: 0 });
    expect(view).toMatchObject({ discount: 20000, total: 180000, coupon: { code: "SAVE", applied: true, message: null } });
  });
  it("never discounts more than the subtotal", () => {
    expect(withCoupon(cart(5000), { code: "BIG", discount: 9000, error: null, minCart: 0 }).total).toBe(0);
  });
  it("keeps a coupon that stopped applying, with the reason and no discount", () => {
    const view = withCoupon(cart(90000), { code: "MIN", discount: 0, error: "min_cart", minCart: 100000 });
    expect(view).toMatchObject({ discount: 0, total: 90000, coupon: { applied: false } });
    expect(view.coupon?.message).toContain("Add ₹100 more");
  });
  it("clears the coupon fields without an evaluation", () => {
    expect(withCoupon(cart(1000), null)).toMatchObject({ coupon: null, discount: 0, total: 1000 });
  });
  it("adds shipping and exclusive GST to the total", () => {
    const view = finaliseCart(cart(100000), null, { ...settings, pricesIncludeGst: false, shippingFee: 5000 });
    expect(view).toMatchObject({ shipping: 5000, tax: 5250, taxInclusive: false, total: 110250 });
  });
});
