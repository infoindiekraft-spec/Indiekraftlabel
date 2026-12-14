import { describe, expect, it } from "vitest";
import { discountPercent, formatINR } from "@/lib/money";

describe("formatINR", () => {
  it("formats paise as rupees with Indian grouping", () => {
    expect(formatINR(12345600)).toBe("₹1,23,456");
    expect(formatINR(199950)).toBe("₹1,999.50");
  });

  it("rejects non-integer and negative amounts", () => {
    expect(() => formatINR(10.5)).toThrow(RangeError);
    expect(() => formatINR(-1)).toThrow(RangeError);
  });
});

describe("discountPercent", () => {
  it("rounds down", () => {
    expect(discountPercent(299900, 199900)).toBe(33);
  });

  it("is zero when there is no discount", () => {
    expect(discountPercent(100000, 100000)).toBe(0);
    expect(discountPercent(0, 0)).toBe(0);
  });
});
