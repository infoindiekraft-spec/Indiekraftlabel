import "server-only";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { getServerSupabase } from "@/lib/supabase/server";
import type { OrderStatus } from "@/lib/order-status";
import type { Json } from "@/types/database";

/*
 * Order writes. Orders are created only through the database function create_order, which
 * re-checks prices, stock and the coupon under row locks and reserves the stock.
 */

export type ShippingAddressSnapshot = {
  name: string;
  phone: string;
  line1: string;
  line2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  pincode: string;
  country: "IN";
};

export type NewOrderItem = {
  variantId: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  tax: number;
  gstRateBp: number;
};

export type NewOrder = {
  checkoutToken: string;
  userId: string | null;
  email: string;
  phone: string;
  shippingAddress: ShippingAddressSnapshot;
  items: NewOrderItem[];
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  total: number;
  taxInclusive: boolean;
  shippingGstRateBp: number;
  couponCode: string | null;
};

export type OrderErrorCode =
  | "empty_cart"
  | "unavailable"
  | "price_changed"
  | "insufficient_stock"
  | "totals_changed"
  | `coupon_${string}`;

/** A refusal from create_order: something changed since the cart was priced. */
export class OrderRefusedError extends Error {
  constructor(
    readonly code: OrderErrorCode,
    readonly variantId: string | null,
  ) {
    super(code);
  }
}

const REFUSALS = /^(empty_cart|unavailable|price_changed|insufficient_stock|totals_changed|coupon_[a-z_]+)$/;

export const RESERVATION_MINUTES = 30;

/** cancellation_reason written by release_expired_reservations (supabase/migrations/…_checkout.sql). */
export const RESERVATION_EXPIRED_REASON = "Payment not completed in time";

export async function createOrder(order: NewOrder): Promise<{ orderId: string; orderNumber: string; created: boolean }> {
  const { data, error } = await getAdminSupabase()
    .rpc("create_order", {
      p_checkout_token: order.checkoutToken,
      // Generated types mark every argument non-null; a guest order has no user.
      p_user_id: order.userId as string,
      p_email: order.email,
      p_phone: order.phone,
      p_shipping_address: order.shippingAddress as unknown as Json,
      p_items: order.items.map((i) => ({
        variant_id: i.variantId,
        quantity: i.quantity,
        unit_price_paise: i.unitPrice,
        discount_paise: i.discount,
        tax_paise: i.tax,
        gst_rate_bp: i.gstRateBp,
      })),
      p_subtotal_paise: order.subtotal,
      p_discount_paise: order.discount,
      p_shipping_paise: order.shipping,
      p_tax_paise: order.tax,
      p_total_paise: order.total,
      p_tax_inclusive: order.taxInclusive,
      p_gst_rate_bp: order.shippingGstRateBp,
      ...(order.couponCode ? { p_coupon_code: order.couponCode } : {}),
      p_reservation_minutes: RESERVATION_MINUTES,
    })
    .single();
  if (error) {
    if (error.code === "P0001" && REFUSALS.test(error.message)) {
      throw new OrderRefusedError(error.message as OrderErrorCode, error.details || null);
    }
    throw new Error(`create order: ${error.code ?? ""} ${error.message}`.trim());
  }
  return { orderId: data.order_id, orderNumber: data.order_number, created: data.created };
}

/** An order with its items, for the confirmation and payment pages (caller checks access). */
export async function getOrderView(orderNumber: string) {
  const { data, error } = await getAdminSupabase()
    .from("orders")
    .select(
      "id, order_number, user_id, email, status, payment_status, access_token_hash, reservation_expires_at, created_at, shipping_address, subtotal_paise, discount_paise, shipping_paise, tax_paise, total_paise, tax_inclusive, coupon_code, cancellation_reason, order_items (id, product_name, product_slug, size, colour, quantity, line_total_paise), order_status_history (to_status)",
    )
    .eq("order_number", orderNumber)
    .maybeSingle();
  if (error) throw new Error(`order view: ${error.code ?? ""} ${error.message}`.trim());
  return data;
}

export type OrderView = NonNullable<Awaited<ReturnType<typeof getOrderView>>>;

export type TransitionErrorCode = "forbidden" | "not_found" | "payment_managed" | "transition_not_allowed" | "reason_required";

/** A refusal from transition_order_status. */
export class TransitionRefusedError extends Error {
  constructor(readonly code: TransitionErrorCode) {
    super(code);
  }
}

const TRANSITION_REFUSALS = /^(forbidden|not_found|payment_managed|transition_not_allowed|reason_required)$/;

/**
 * Moves an order to a fulfilment, return or cancellation status as the signed-in staff
 * member, so the history records who did it. Payment states are refused (they belong to
 * the payment functions); cancelling needs a reason and puts the stock back.
 */
export async function transitionOrderStatus(orderId: string, status: OrderStatus, note?: string): Promise<OrderStatus> {
  const db = await getServerSupabase();
  if (!db) throw new Error("Supabase is not configured");
  const { data, error } = await db.rpc("transition_order_status", {
    p_order_id: orderId,
    p_status: status,
    ...(note ? { p_note: note } : {}),
  });
  if (error) {
    if (error.code === "P0001" && TRANSITION_REFUSALS.test(error.message)) {
      throw new TransitionRefusedError(error.message as TransitionErrorCode);
    }
    throw new Error(`transition order: ${error.code ?? ""} ${error.message}`.trim());
  }
  return data;
}
