import { describe, expect, it } from "vitest";
import { niceTicks, parseRange, periodDelta } from "@/features/admin/dashboard/scale";
import { formatINRCompact } from "@/lib/money";

describe("niceTicks", () => {
  it("covers the maximum with round steps", () => {
    expect(niceTicks(950_000)).toEqual([0, 250_000, 500_000, 750_000, 1_000_000]);
    expect(niceTicks(100_000)).toEqual([0, 25_000, 50_000, 75_000, 100_000]);
    const t = niceTicks(1_234_567);
    expect(t[0]).toBe(0);
    expect(t.at(-1)!).toBeGreaterThanOrEqual(1_234_567);
    expect(t.length).toBeLessThanOrEqual(6);
  });

  it("gives an axis when there are no sales", () => {
    expect(niceTicks(0)).toEqual([0, 100_000, 200_000, 300_000, 400_000]);
  });
});

describe("periodDelta", () => {
  it("compares with the previous period", () => {
    expect(periodDelta(150, 100)).toEqual({ direction: "up", percent: 50 });
    expect(periodDelta(50, 100)).toEqual({ direction: "down", percent: -50 });
    expect(periodDelta(100, 100)).toEqual({ direction: "flat", percent: 0 });
  });

  it("has no percentage when the previous period was empty", () => {
    expect(periodDelta(100, 0)).toEqual({ direction: "up", percent: null });
    expect(periodDelta(0, 0)).toEqual({ direction: "flat", percent: null });
  });
});

describe("parseRange and compact rupees", () => {
  it("accepts only the offered ranges", () => {
    expect(parseRange("7")).toBe(7);
    expect(parseRange("90")).toBe(90);
    expect(parseRange("365")).toBe(30);
    expect(parseRange(undefined)).toBe(30);
    expect(parseRange(["7", "90"])).toBe(7);
  });

  it("shortens in the Indian system", () => {
    expect(formatINRCompact(95_000)).toBe("₹950");
    expect(formatINRCompact(1_200_000)).toBe("₹12K");
    expect(formatINRCompact(15_000_000)).toBe("₹1.5L");
  });
});
