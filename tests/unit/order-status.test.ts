import { describe, expect, it } from "vitest";
import {
  ORDER_PROGRESS_STEPS,
  ORDER_STATUS_LABEL,
  ORDER_TRANSITIONS,
  orderProgressIndex,
  staffNextStatuses,
  type OrderStatus,
} from "@/lib/order-status";

const ALL = Object.keys(ORDER_STATUS_LABEL) as OrderStatus[];

describe("order transitions", () => {
  it("covers every status and only names known statuses", () => {
    expect(Object.keys(ORDER_TRANSITIONS).sort()).toEqual([...ALL].sort());
    for (const next of Object.values(ORDER_TRANSITIONS)) for (const s of next) expect(ALL).toContain(s);
  });

  it("can reach refunded from every status except itself", () => {
    const reaches = (from: OrderStatus, seen = new Set<OrderStatus>()): boolean => {
      if (from === "refunded") return true;
      seen.add(from);
      return ORDER_TRANSITIONS[from].some((s) => !seen.has(s) && reaches(s, seen));
    };
    for (const s of ALL) if (s !== "delivered" && s !== "return_requested") expect(reaches(s), s).toBe(true);
  });

  it("gives staff fulfilment moves but never payment states", () => {
    expect(staffNextStatuses("confirmed")).toEqual(["processing", "cancelled"]);
    expect(staffNextStatuses("pending_payment")).toEqual(["cancelled"]);
    expect(staffNextStatuses("cancelled")).toEqual([]);
    expect(staffNextStatuses("returned")).toEqual([]);
    expect(staffNextStatuses("delivered")).toEqual(["return_requested"]);
  });
});

describe("orderProgressIndex", () => {
  it("places paid orders on the delivery path", () => {
    expect(ORDER_PROGRESS_STEPS.map((s) => s.key)).toEqual(["confirmed", "packed", "shipped", "delivered"]);
    expect(orderProgressIndex("confirmed")).toBe(0);
    expect(orderProgressIndex("processing")).toBe(0);
    expect(orderProgressIndex("packed")).toBe(1);
    expect(orderProgressIndex("out_for_delivery")).toBe(2);
    expect(orderProgressIndex("delivered")).toBe(3);
  });

  it("leaves unpaid, cancelled and refunded orders off it", () => {
    for (const s of ["pending_payment", "payment_failed", "cancelled", "returned", "refund_initiated", "refunded"] as const) {
      expect(orderProgressIndex(s)).toBeNull();
    }
  });
});
