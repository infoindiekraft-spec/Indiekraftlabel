import { describe, expect, it } from "vitest";
import { manualNextStatuses, suggestedRefund, unrefundedReturns } from "@/features/admin/orders/format";
import { ADMIN_SECTIONS } from "@/features/admin/roles";
import { ORDER_TRANSITIONS, type OrderStatus } from "@/lib/order-status";
import { deliveredAt, returnDeadline, returnedQuantities, returnWindowOpen } from "@/lib/returns";

const ret = (over: Partial<{ order_item_id: string; quantity: number; status: string; refund_amount_paise: number | null; refund_id: string | null }>) => ({
  order_item_id: "a",
  quantity: 1,
  status: "requested",
  refund_amount_paise: 1000,
  refund_id: null,
  ...over,
});

describe("manualNextStatuses", () => {
  it("walks fulfilment one step at a time, with cancel until packed", () => {
    expect(manualNextStatuses("confirmed")).toEqual(["processing", "cancelled"]);
    expect(manualNextStatuses("packed")).toEqual(["shipped", "cancelled"]);
    expect(manualNextStatuses("shipped")).toEqual(["out_for_delivery", "delivered"]);
  });

  it("leaves returns and payment states to their own flows", () => {
    for (const s of ["delivered", "return_requested", "returned", "cancelled", "refund_initiated", "refunded"] as OrderStatus[]) {
      expect(manualNextStatuses(s)).toEqual([]);
    }
    // An unpaid order can only be cancelled by hand (its reserved stock goes back on sale).
    expect(manualNextStatuses("pending_payment")).toEqual(["cancelled"]);
    expect(manualNextStatuses("payment_failed")).toEqual(["cancelled"]);
  });

  it("never offers a move the database forbids", () => {
    for (const [from, to] of Object.entries(ORDER_TRANSITIONS)) {
      for (const s of manualNextStatuses(from as OrderStatus)) expect(to).toContain(s);
    }
  });
});

describe("return helpers", () => {
  it("counts returned quantities, ignoring rejected and cancelled returns", () => {
    const q = returnedQuantities([ret({ quantity: 2 }), ret({ status: "rejected" }), ret({ status: "cancelled" }), ret({ order_item_id: "b", status: "received" })]);
    expect(q.get("a")).toBe(2);
    expect(q.get("b")).toBe(1);
  });

  it("uses the latest delivery for the window", () => {
    const at = deliveredAt([
      { to_status: "shipped", created_at: "2026-12-01T00:00:00Z" },
      { to_status: "delivered", created_at: "2026-12-02T00:00:00Z" },
      { to_status: "delivered", created_at: "2026-12-05T00:00:00Z" },
    ]);
    expect(at).toBe("2026-12-05T00:00:00Z");
    expect(returnDeadline(at, 7)?.toISOString()).toBe("2026-12-12T00:00:00.000Z");
  });

  it("keeps online returns closed without a window or a delivery", () => {
    expect(returnDeadline("2026-12-05T00:00:00Z", null)).toBeNull();
    expect(returnDeadline(null, 7)).toBeNull();
    expect(returnWindowOpen(null)).toBe(false);
    const deadline = new Date("2026-12-12T00:00:00Z");
    expect(returnWindowOpen(deadline, new Date("2026-12-11T23:59:00Z"))).toBe(true);
    expect(returnWindowOpen(deadline, new Date("2026-12-12T00:00:00Z"))).toBe(false);
  });
});

describe("suggestedRefund", () => {
  it("suggests the whole refundable amount for a cancelled order", () => {
    expect(suggestedRefund("cancelled", [], 129900)).toBe(129900);
  });

  it("adds up received returns that have no refund yet, capped at what is left", () => {
    const returns = [ret({ status: "received", refund_amount_paise: 50000 }), ret({ status: "received", refund_amount_paise: 30000 }), ret({ status: "received", refund_id: "r1" }), ret({ status: "approved" })];
    expect(unrefundedReturns(returns)).toHaveLength(2);
    expect(suggestedRefund("returned", returns, 100000)).toBe(80000);
    expect(suggestedRefund("returned", returns, 60000)).toBe(60000);
  });
});

describe("admin navigation", () => {
  it("lists orders and customers for staff", () => {
    expect(ADMIN_SECTIONS.find((s) => s.href === "/admin/orders")?.role).toBe("staff");
    expect(ADMIN_SECTIONS.find((s) => s.href === "/admin/customers")?.role).toBe("staff");
  });
});
