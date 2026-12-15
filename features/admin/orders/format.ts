import { staffNextStatuses, type OrderStatus } from "@/lib/order-status";

/*
 * Pure helpers for the admin order screens (unit-tested).
 */

/**
 * The steps staff can take by hand. Returns move the order themselves (opening one sets
 * "Return requested"; deciding them settles it), so those states have no manual step.
 */
export function manualNextStatuses(status: OrderStatus): OrderStatus[] {
  if (status === "return_requested" || status === "returned") return [];
  return staffNextStatuses(status).filter((s) => s !== "return_requested");
}

export const MANUAL_STEP_LABEL: Partial<Record<OrderStatus, string>> = {
  processing: "Start processing",
  packed: "Mark packed",
  shipped: "Mark shipped",
  out_for_delivery: "Mark out for delivery",
  delivered: "Mark delivered",
  cancelled: "Cancel order",
};

/** Orders whose tracking can be added or changed. */
export const TRACKABLE: readonly OrderStatus[] = ["confirmed", "processing", "packed", "shipped", "out_for_delivery", "delivered"];

/** Orders on which staff can open a return. */
export const RETURNABLE: readonly OrderStatus[] = ["delivered", "return_requested"];

export { returnedQuantities } from "@/lib/returns";

type ReturnLike = { order_item_id: string; quantity: number; status: string; refund_amount_paise: number | null; refund_id: string | null };

/** Received returns that have no refund yet: what a refund on a returned order normally covers. */
export function unrefundedReturns<T extends ReturnLike>(returns: readonly T[]): T[] {
  return returns.filter((r) => r.status === "received" && !r.refund_id);
}

/**
 * The amount to suggest in the refund form: the received returns' suggested amounts, or the
 * whole refundable amount for a cancelled order. Never more than is left to refund.
 */
export function suggestedRefund(status: OrderStatus, returns: readonly ReturnLike[], refundable: number): number {
  if (status === "cancelled") return refundable;
  const sum = unrefundedReturns(returns).reduce((n, r) => n + (r.refund_amount_paise ?? 0), 0);
  return Math.min(sum, refundable);
}
