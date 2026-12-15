import { describe, expect, it } from "vitest";
import { orderOutcome } from "@/features/orders/outcome";

const EXPIRED = "Payment not completed in time";
type Input = Parameters<typeof orderOutcome>[0];
/** The customer-facing money note of a non-paid outcome. */
const money = (out: ReturnType<typeof orderOutcome>) => ("money" in out ? out.money : null);

const order = (o: Partial<Input>): Input => ({
  status: "confirmed",
  payment_status: "captured",
  cancellation_reason: null,
  order_status_history: [{ to_status: "pending_payment" }, { to_status: "confirmed" }],
  ...o,
});

describe("orderOutcome", () => {
  it("treats every status after confirmation as paid", () => {
    for (const status of ["confirmed", "processing", "packed", "shipped", "delivered", "return_requested", "returned"] as const) {
      expect(orderOutcome(order({ status }), EXPIRED).kind).toBe("paid");
    }
  });

  it("sends unpaid orders to retry", () => {
    expect(orderOutcome(order({ status: "pending_payment", payment_status: "created" }), EXPIRED).kind).toBe("unpaid");
    expect(orderOutcome(order({ status: "payment_failed", payment_status: "failed" }), EXPIRED).kind).toBe("unpaid");
  });

  it("explains expiry, with or without a late payment", () => {
    const unpaid = [{ to_status: "pending_payment" as const }, { to_status: "cancelled" as const }];
    expect(orderOutcome(order({ status: "cancelled", payment_status: "created", cancellation_reason: EXPIRED, order_status_history: unpaid }), EXPIRED))
      .toEqual({ kind: "expired", money: "No money was taken." });
    expect(money(orderOutcome(order({ status: "refunded", payment_status: "refunded", cancellation_reason: EXPIRED, order_status_history: unpaid }), EXPIRED)))
      .toMatch(/arrived late and has been refunded/);
  });

  it("separates a staff cancellation before payment", () => {
    const out = orderOutcome(
      order({ status: "cancelled", payment_status: "created", cancellation_reason: "Duplicate order", order_status_history: [{ to_status: "pending_payment" }] }),
      EXPIRED,
    );
    expect(out).toEqual({ kind: "cancelled_unpaid", money: "No money was taken." });
  });

  it("promises a refund for a paid order that was cancelled", () => {
    expect(orderOutcome(order({ status: "cancelled", cancellation_reason: "Out of stock" }), EXPIRED)).toEqual({
      kind: "cancelled_paid",
      money: "Your payment will be refunded in full to the original payment method. We'll confirm when the refund starts.",
    });
    expect(money(orderOutcome(order({ status: "refund_initiated", payment_status: "refund_pending" }), EXPIRED))).toMatch(/5–7 working days/);
    expect(money(orderOutcome(order({ status: "refunded", payment_status: "refunded" }), EXPIRED))).toMatch(/refunded in full/);
  });
});
