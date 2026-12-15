import type { Database } from "@/types/database";

export type OrderStatus = Database["public"]["Enums"]["order_status"];
export type PaymentStatus = Database["public"]["Enums"]["payment_status"];
export type ShipmentStatus = Database["public"]["Enums"]["shipment_status"];
export type ReturnStatus = Database["public"]["Enums"]["return_status"];

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending_payment: "Awaiting payment",
  payment_failed: "Payment failed",
  confirmed: "Confirmed",
  processing: "Processing",
  packed: "Packed",
  shipped: "Shipped",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
  return_requested: "Return requested",
  returned: "Returned",
  refund_initiated: "Refund initiated",
  refunded: "Refunded",
};

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  created: "Not paid",
  authorized: "Authorised",
  captured: "Paid",
  failed: "Failed",
  refund_pending: "Refund pending",
  refunded: "Refunded",
  partially_refunded: "Partially refunded",
};

export const SHIPMENT_STATUS_LABEL: Record<ShipmentStatus, string> = {
  pending: "Preparing",
  created: "Shipment created",
  pickup_scheduled: "Pickup scheduled",
  picked_up: "Picked up",
  in_transit: "In transit",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  failed_delivery: "Delivery attempt failed",
  rto_initiated: "Returning to sender",
  rto_delivered: "Returned to sender",
  cancelled: "Cancelled",
};

export const RETURN_STATUS_LABEL: Record<ReturnStatus, string> = {
  requested: "Requested",
  approved: "Approved",
  rejected: "Not approved",
  received: "Received",
  refunded: "Refunded",
  cancelled: "Cancelled",
};

export function orderStatusTone(status: OrderStatus): "neutral" | "good" | "bad" {
  if (["payment_failed", "cancelled"].includes(status)) return "bad";
  if (["delivered", "refunded", "returned"].includes(status)) return "good";
  return "neutral";
}

/**
 * Allowed moves, mirroring public.order_transition_allowed (the database enforces them;
 * tests/integration/order-status-parity.test.ts keeps the two in step).
 */
export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending_payment: ["confirmed", "payment_failed", "cancelled"],
  payment_failed: ["pending_payment", "confirmed", "cancelled"],
  confirmed: ["processing", "cancelled"],
  processing: ["packed", "cancelled"],
  packed: ["shipped", "cancelled"],
  shipped: ["out_for_delivery", "delivered"],
  out_for_delivery: ["delivered"],
  delivered: ["return_requested"],
  return_requested: ["returned", "delivered"],
  returned: ["refund_initiated"],
  cancelled: ["refund_initiated"],
  refund_initiated: ["refunded"],
  refunded: [],
};

/** States only the payment functions may set; staff never pick these by hand. */
export const PAYMENT_MANAGED_STATUSES: readonly OrderStatus[] = [
  "pending_payment",
  "payment_failed",
  "confirmed",
  "refund_initiated",
  "refunded",
];

/** The moves staff can make from a status with transition_order_status. */
export function staffNextStatuses(status: OrderStatus): OrderStatus[] {
  return ORDER_TRANSITIONS[status].filter((s) => !PAYMENT_MANAGED_STATUSES.includes(s));
}

export const ORDER_PROGRESS_STEPS = [
  { key: "confirmed", label: "Confirmed" },
  { key: "packed", label: "Packed" },
  { key: "shipped", label: "Shipped" },
  { key: "delivered", label: "Delivered" },
] as const;

/**
 * How far a paid order has come along the delivery path: the index of the last step reached
 * in ORDER_PROGRESS_STEPS, or null when the order is not on that path (unpaid, cancelled,
 * returned or refunded).
 */
export function orderProgressIndex(status: OrderStatus): number | null {
  switch (status) {
    case "confirmed":
    case "processing":
      return 0;
    case "packed":
      return 1;
    case "shipped":
    case "out_for_delivery":
      return 2;
    case "delivered":
    case "return_requested":
      return 3;
    default:
      return null;
  }
}
