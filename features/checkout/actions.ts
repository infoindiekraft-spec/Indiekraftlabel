"use server";

import { createAddress, getAddress } from "@/database/account";
import { DELIVERY_AREA } from "@/lib/delivery-area";
import { variantFacts } from "@/database/cart";
import { evaluateCoupon } from "@/database/coupons";
import { createOrder, OrderRefusedError, type ShippingAddressSnapshot } from "@/database/orders";
import { getTaxSettings } from "@/database/settings";
import { getCurrentUser } from "@/features/auth/session";
import { fieldErrors, type FieldErrors } from "@/features/auth/schemas";
import { couponMessage } from "@/features/cart/coupons";
import { priceCart } from "@/features/cart/pricing";
import { currentCart } from "@/features/cart/session";
import { computeTotals } from "@/features/cart/totals";
import { issueOrderAccess } from "@/features/orders/access";
import { checkDelivery } from "@/features/shipping/delivery";
import { isSupabaseConfigured } from "@/lib/env.public";
import { allow, clientKey } from "@/lib/rate-limit";
import type { CouponError } from "@/types/cart";
import { checkoutAddressSchema, checkoutSchema } from "./schemas";

export type PlaceOrderResult =
  | { ok: true; orderId: string; orderNumber: string; total: number }
  | {
      ok: false;
      message: string;
      fields?: FieldErrors;
      /** The cart changed (stock, price, coupon): the client should reload it. */
      cartChanged?: boolean;
    };

const refused = (message: string, extra: Partial<Extract<PlaceOrderResult, { ok: false }>> = {}): PlaceOrderResult => ({
  ok: false,
  message,
  ...extra,
});

/**
 * Turns the current cart into a pending_payment order. Everything is recomputed here from
 * the database (prices, stock, coupon, tax, shipping); nothing about money comes from the
 * browser. create_order then re-checks prices, stock and the coupon under row locks and
 * reserves the stock for RESERVATION_MINUTES.
 */
export async function placeOrder(input: unknown): Promise<PlaceOrderResult> {
  if (!isSupabaseConfigured()) return refused("Checkout needs the store database, which this preview does not have.");
  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) return refused("Please check the highlighted fields.", { fields: fieldErrors(parsed.error) });
  const data = parsed.data;

  try {
    if (!(await allow("checkout", await clientKey(), 20, 600))) {
      return refused("Too many attempts. Please wait a few minutes and try again.");
    }
    const user = await getCurrentUser();
    const email = user?.email ?? data.email;

    // Collect every field problem at once, so the customer fixes them in one pass.
    const fields: FieldErrors = {};
    if (!email) fields.email = "Enter a valid email address.";
    let address: ShippingAddressSnapshot | null = null;
    let typedAddress = false;
    if (data.addressId && user) {
      const saved = await getAddress(user.id, data.addressId);
      if (!saved) return refused("Choose a delivery address.");
      address = {
        name: saved.name,
        phone: saved.phone,
        line1: saved.line1,
        line2: saved.line2,
        landmark: saved.landmark,
        city: saved.city,
        state: saved.state,
        pincode: saved.pincode,
        country: "IN",
      };
    } else {
      const a = checkoutAddressSchema.safeParse(data.address);
      if (a.success) {
        address = { ...a.data, country: "IN" };
        typedAddress = true;
      } else Object.assign(fields, fieldErrors(a.error));
    }
    if (!email || !address) return refused("Please check the highlighted fields.", { fields });

    const cart = await currentCart();
    const items = await cart.items();
    if (!items.length) return refused("Your cart is empty.", { cartChanged: true });
    const { details } = await variantFacts(items.map((i) => i.variantId));
    const priced = priceCart(items, details);
    if (priced.hasIssues) {
      return refused("Some items in your cart need attention. Please review your cart.", { cartChanged: true });
    }

    // A PIN code outside the delivery area, or that the courier cannot reach, is refused before stock is held. When shipping is not
    // connected or the provider cannot be asked, the order goes ahead (staff arrange delivery).
    const units = priced.lines.reduce((n, l) => n + l.quantity, 0);
    const delivery = await checkDelivery({ pincode: address.pincode, units, value: priced.subtotal });
    if (delivery.status === "unserviceable") {
      return refused(`Sorry, we can't deliver to ${address.pincode} yet. We currently deliver across ${DELIVERY_AREA.name} only.`, {
        fields: typedAddress ? { pincode: "We can't deliver to this PIN code yet." } : undefined,
      });
    }

    const [settings, code] = await Promise.all([getTaxSettings(), cart.coupon()]);
    let discount = 0;
    if (code) {
      const evaluation = await evaluateCoupon({ code, subtotal: priced.subtotal, userId: user?.id, email });
      if (evaluation.error) {
        return refused(`Code ${code} can't be used: ${couponMessage(evaluation.error, evaluation.minCart, priced.subtotal)} Remove it to continue.`, {
          cartChanged: true,
        });
      }
      discount = evaluation.discount;
    }
    const totals = computeTotals(
      priced.lines.map((l) => ({ key: l.variantId, lineTotal: l.lineTotal, quantity: l.quantity })),
      discount,
      settings,
    );
    const amounts = new Map(totals.lines.map((l) => [l.key, l]));

    const order = await createOrder({
      checkoutToken: data.checkoutToken,
      userId: user?.id ?? null,
      email,
      phone: address.phone,
      shippingAddress: address,
      items: priced.lines.map((l) => {
        const a = amounts.get(l.variantId)!;
        return {
          variantId: l.variantId,
          quantity: l.quantity,
          unitPrice: l.unitPrice!,
          discount: a.discount,
          tax: a.tax,
          gstRateBp: a.rateBp,
        };
      }),
      subtotal: totals.subtotal,
      discount: totals.discount,
      shipping: totals.shipping,
      tax: totals.tax,
      total: totals.total,
      taxInclusive: totals.taxInclusive,
      shippingGstRateBp: totals.shippingRateBp,
      couponCode: code,
    });

    // Lets this browser pay for and view the order without an account (rotated on every call).
    await issueOrderAccess(order.orderId, order.orderNumber);

    if (order.created && user && typedAddress && data.saveAddress) {
      // Convenience only: the order already holds its own copy of the address.
      try {
        await createAddress(user.id, { ...address, is_default: false });
      } catch (e) {
        console.error("[checkout] save address failed", e);
      }
    }
    return { ok: true, orderId: order.orderId, orderNumber: order.orderNumber, total: totals.total };
  } catch (e) {
    if (e instanceof OrderRefusedError) return refused(refusalMessage(e.code), { cartChanged: true });
    console.error("[checkout] place order failed", e);
    return refused("We couldn't place your order. Nothing has been charged. Please try again.");
  }
}

function refusalMessage(code: OrderRefusedError["code"]): string {
  if (code.startsWith("coupon_")) {
    return `${couponMessage(code.slice(7) as CouponError, 0, 0)} Remove the code to continue.`;
  }
  switch (code) {
    case "insufficient_stock":
      return "Some items sold out while you were checking out. Please review your cart.";
    case "unavailable":
      return "An item in your cart is no longer available. Please review your cart.";
    case "empty_cart":
      return "Your cart is empty.";
    default:
      return "Prices changed while you were checking out. Please review your cart.";
  }
}
