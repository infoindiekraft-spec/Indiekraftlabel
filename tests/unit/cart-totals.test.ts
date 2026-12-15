import { describe, expect, it } from "vitest";
import { allocateDiscount, computeTotals, gstOn, type TaxSettings } from "@/features/cart/totals";

const settings = (over: Partial<TaxSettings> = {}): TaxSettings => ({
  pricesIncludeGst: true,
  gstLowRateBp: 500,
  gstHighRateBp: 1800,
  gstThreshold: 250000,
  shippingFee: 0,
  freeShippingMin: null,
  ...over,
});

describe("allocateDiscount", () => {
  it("splits in proportion and adds up exactly", () => {
    const parts = allocateDiscount([100000, 200000, 33333], 10001);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(10001);
    expect(parts[1]).toBeGreaterThan(parts[0]);
  });
  it("never allocates more than the lines are worth", () => {
    expect(allocateDiscount([500, 500], 5000)).toEqual([500, 500]);
  });
  it("allocates nothing without a discount", () => {
    expect(allocateDiscount([100, 200], 0)).toEqual([0, 0]);
  });
});

describe("gstOn", () => {
  it("extracts the GST inside an inclusive price", () => {
    expect(gstOn(105000, 500, true)).toBe(5000); // ₹1,050 incl. 5% → ₹50 GST
    expect(gstOn(118000, 1800, true)).toBe(18000);
  });
  it("adds GST to an exclusive price", () => {
    expect(gstOn(100000, 1800, false)).toBe(18000);
  });
  it("rounds half up to the paisa", () => {
    expect(gstOn(1050, 500, true)).toBe(50);
    expect(gstOn(10, 500, false)).toBe(1); // 0.5 paise → 1
  });
});

describe("computeTotals", () => {
  it("tax-inclusive: total is unchanged and GST is shown as included", () => {
    const t = computeTotals([{ key: "a", lineTotal: 189000, quantity: 1 }], 0, settings());
    expect(t).toMatchObject({ subtotal: 189000, tax: 9000, total: 189000, taxInclusive: true });
    expect(t.lines[0].rateBp).toBe(500);
  });
  it("applies the high slab above ₹2,500 per piece (excluding GST)", () => {
    // ₹2,625 incl. 5% = ₹2,500 taxable → low; ₹2,626 → high.
    expect(computeTotals([{ key: "a", lineTotal: 262500, quantity: 1 }], 0, settings()).lines[0].rateBp).toBe(500);
    expect(computeTotals([{ key: "a", lineTotal: 262600, quantity: 1 }], 0, settings()).lines[0].rateBp).toBe(1800);
  });
  it("uses the per-piece value, not the line value", () => {
    expect(computeTotals([{ key: "a", lineTotal: 400000, quantity: 2 }], 0, settings()).lines[0].rateBp).toBe(500);
  });
  it("a discount can move a piece into the lower slab", () => {
    const t = computeTotals([{ key: "a", lineTotal: 280000, quantity: 1 }], 30000, settings());
    expect(t.lines[0]).toMatchObject({ discount: 30000, rateBp: 500 });
    expect(t.total).toBe(250000);
  });
  it("tax-exclusive: GST is added to the total, shipping taxed at the highest line rate", () => {
    const t = computeTotals(
      [
        { key: "a", lineTotal: 100000, quantity: 1 },
        { key: "b", lineTotal: 300000, quantity: 1 },
      ],
      0,
      settings({ pricesIncludeGst: false, shippingFee: 10000 }),
    );
    expect(t.lines.map((l) => l.rateBp)).toEqual([500, 1800]);
    expect(t.shippingRateBp).toBe(1800);
    expect(t.tax).toBe(5000 + 54000 + 1800);
    expect(t.total).toBe(400000 + 10000 + 60800);
  });
  it("shipping is free from the threshold, measured after discount", () => {
    const s = settings({ shippingFee: 9900, freeShippingMin: 200000 });
    const line = [{ key: "a", lineTotal: 210000, quantity: 1 }];
    expect(computeTotals(line, 0, s)).toMatchObject({ shipping: 0, freeShippingRemaining: null });
    expect(computeTotals(line, 20000, s)).toMatchObject({ shipping: 9900, freeShippingRemaining: 10000 });
  });
  it("an empty cart costs nothing", () => {
    expect(computeTotals([], 0, settings({ shippingFee: 9900 }))).toMatchObject({ total: 0, shipping: 0, tax: 0 });
  });
});
