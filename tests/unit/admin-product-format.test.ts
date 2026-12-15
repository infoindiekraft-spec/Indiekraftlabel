import { describe, expect, it } from "vitest";
import { discountPercent, parseRupees, parseTags, priceFromDiscount, rupeesText, slugify, variantSku } from "@/features/admin/products/format";

describe("parseRupees", () => {
  it("reads the ways people type prices", () => {
    expect(parseRupees("1299")).toBe(129_900);
    expect(parseRupees("1,299.50")).toBe(129_950);
    expect(parseRupees("₹ 1,299.5")).toBe(129_950);
    expect(parseRupees("0")).toBe(0);
    expect(parseRupees("  ")).toBeNull();
  });

  it("refuses anything else", () => {
    for (const bad of ["-5", "12.345", "abc", "1e3", "1.2.3", "9999999999"]) expect(parseRupees(bad)).toBeNaN();
  });

  it("round-trips with rupeesText", () => {
    for (const p of [0, 100, 129_900, 129_950, 5]) expect(parseRupees(rupeesText(p))).toBe(p);
    expect(rupeesText(null)).toBe("");
  });
});

describe("discounts", () => {
  it("works out the percentage off MRP", () => {
    expect(discountPercent(200_000, 150_000)).toBe(25);
    expect(discountPercent(299_900, 199_900)).toBe(33);
    expect(discountPercent(100_000, 100_000)).toBeNull();
    expect(discountPercent(null, 100_000)).toBeNull();
  });

  it("sets a price from a percentage, in whole rupees", () => {
    expect(priceFromDiscount(200_000, 25)).toBe(150_000);
    expect(priceFromDiscount(299_900, 33)).toBe(200_900);
  });
});

describe("slugs, SKUs and tags", () => {
  it("makes URL slugs", () => {
    expect(slugify("Linen Overshirt — Olive")).toBe("linen-overshirt-olive");
    expect(slugify("  Café Tee & Shorts!! ")).toBe("cafe-tee-and-shorts");
    expect(slugify("---")).toBe("");
  });

  it("makes variant SKUs", () => {
    expect(variantSku("ik-ovr-01", "Olive Green", "M")).toBe("IK-OVR-01-OLI-M");
    expect(variantSku("IK-TEE", "Black", "XXL")).toBe("IK-TEE-BLA-XXL");
    expect(variantSku("IK-JEANS", "Indigo", "32")).toBe("IK-JEANS-IND-32");
  });

  it("cleans tags", () => {
    expect(parseTags("Linen, summer ,linen,,  Relaxed   fit")).toEqual(["linen", "summer", "relaxed fit"]);
  });
});
