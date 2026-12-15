import type { OrderStatus, PaymentStatus } from "@/lib/order-status";

/*
 * Which outcome page an order belongs on, and what to tell the customer about their money.
 * Pure, so the success and failed pages agree and the rules are unit-tested.
 */

export type OrderOutcome =
  | { kind: "paid" }
  | { kind: "unpaid" }
  | { kind: "expired"; money: string }
  | { kind: "cancelled_unpaid"; money: string }
  | { kind: "cancelled_paid"; money: string };

type OutcomeInput = {
  status: OrderStatus;
  payment_status: PaymentStatus;
  cancellation_reason: string | null;
  order_status_history: { to_status: OrderStatus }[];
};

const CANCELLED: readonly OrderStatus[] = ["cancelled", "refund_initiated", "refunded"];

const LATE_PAYMENT_NOTE: Partial<Record<PaymentStatus, string>> = {
  captured: "A payment for it arrived late. It will be refunded in full to the original payment method.",
  refund_pending: "A payment for it arrived late. A full refund to the original payment method has been started; banks usually take 5–7 working days.",
  refunded: "A payment for it arrived late and has been refunded in full to the original payment method.",
};

const PAID_REFUND_NOTE: Partial<Record<PaymentStatus, string>> = {
  refund_pending: "A full refund to the original payment method has been started; banks usually take 5–7 working days.",
  refunded: "Your payment has been refunded in full to the original payment method.",
};

export function orderOutcome(order: OutcomeInput, expiredReason: string): OrderOutcome {
  if (order.status === "pending_payment" || order.status === "payment_failed") return { kind: "unpaid" };
  if (!CANCELLED.includes(order.status)) return { kind: "paid" };

  const wasConfirmed = order.order_status_history.some((h) => h.to_status === "confirmed");
  if (wasConfirmed) {
    return {
      kind: "cancelled_paid",
      money:
        PAID_REFUND_NOTE[order.payment_status] ??
        "Your payment will be refunded in full to the original payment method. We'll confirm when the refund starts.",
    };
  }
  const money = LATE_PAYMENT_NOTE[order.payment_status] ?? "No money was taken.";
  return order.cancellation_reason === expiredReason ? { kind: "expired", money } : { kind: "cancelled_unpaid", money };
}
