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
