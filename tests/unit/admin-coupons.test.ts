import { describe, expect, it } from "vitest";
import { couponState, discountText, istInputValue, parseIstInput, parsePercent, type CouponLike } from "@/features/admin/coupons/format";
import { couponSchema } from "@/features/admin/coupons/schemas";
import { collectionSchema } from "@/features/admin/collections/schemas";

const base: CouponLike = {
  discount_type: "percent",
  value: 1000,
  max_discount_paise: null,
  min_cart_paise: 0,
  starts_at: null,
  expires_at: null,
  usage_limit_total: null,
  usage_limit_per_customer: null,
  is_active: true,
};

const form = (over: Record<string, string | boolean> = {}) => ({
  code: "welcome10",
  description: "",
  discount_type: "percent",
  value: "10",
  max_discount_paise: "",
  min_cart_paise: "",
  starts_at: "",
  expires_at: "",
  usage_limit_total: "",
  usage_limit_per_customer: "",
  is_active: true,
  ...over,
});

describe("coupon values", () => {
  it("reads percentages as basis points", () => {
    expect(parsePercent("10")).toBe(1000);
    expect(parsePercent("12.5%")).toBe(1250);
    expect(parsePercent("100")).toBe(10000);
    expect(parsePercent("0")).toBeNaN();
    expect(parsePercent("101")).toBeNaN();
    expect(parsePercent("1.234")).toBeNaN();
    expect(parsePercent("ten")).toBeNaN();
  });

  it("reads and writes India time", () => {
    expect(parseIstInput("2026-12-20T10:00")).toBe("2026-12-20T04:30:00.000Z");
    expect(parseIstInput("")).toBeNull();
    expect(parseIstInput("2026-02-30T10:00")).toBeUndefined();
    expect(istInputValue("2026-12-20T04:30:00.000Z")).toBe("2026-12-20T10:00");
    expect(istInputValue(null)).toBe("");
  });

  it("describes the discount", () => {
    expect(discountText(base)).toBe("10% off");
    expect(discountText({ ...base, max_discount_paise: 50000 })).toBe("10% off (up to ₹500)");
    expect(discountText({ discount_type: "fixed", value: 20000, max_discount_paise: null })).toBe("₹200 off");
  });

  it("works out whether a coupon can be used now, like checkout", () => {
    const now = new Date("2026-12-15T12:00:00Z");
    expect(couponState(base, 0, now)).toBe("live");
    expect(couponState({ ...base, is_active: false }, 0, now)).toBe("off");
    expect(couponState({ ...base, starts_at: "2026-12-16T00:00:00Z" }, 0, now)).toBe("scheduled");
    expect(couponState({ ...base, expires_at: "2026-12-15T12:00:00Z" }, 0, now)).toBe("expired");
    expect(couponState({ ...base, usage_limit_total: 5 }, 5, now)).toBe("used_up");
  });
});

describe("coupon form", () => {
  it("normalises a valid percentage coupon", () => {
    const r = couponSchema.safeParse(form({ max_discount_paise: "500", min_cart_paise: "1999" }));
    expect(r.success && r.data).toMatchObject({ code: "WELCOME10", value: 1000, max_discount_paise: 50000, min_cart_paise: 199900, description: null });
  });

  it("drops the cap on a fixed amount and stores rupees as paise", () => {
    const r = couponSchema.safeParse(form({ discount_type: "fixed", value: "250", max_discount_paise: "500" }));
    expect(r.success && r.data).toMatchObject({ value: 25000, max_discount_paise: null });
  });

  it("explains mistakes on the right field", () => {
    const r = couponSchema.safeParse(form({ code: "a b", value: "150", starts_at: "2026-12-20T10:00", expires_at: "2026-12-19T10:00", usage_limit_total: "0" }));
    expect(r.success).toBe(false);
    const paths = r.success ? [] : r.error.issues.map((i) => i.path[0]);
    expect(paths).toEqual(expect.arrayContaining(["code", "usage_limit_total"]));
  });

  it("checks the value and the dates once the fields themselves are valid", () => {
    const r = couponSchema.safeParse(form({ value: "150", starts_at: "2026-12-20T10:00", expires_at: "2026-12-19T10:00" }));
    const paths = r.success ? [] : r.error.issues.map((i) => i.path[0]);
    expect(paths).toEqual(["value", "expires_at"]);
  });
});

describe("collection form", () => {
  const c = (over: Record<string, string | boolean> = {}) => ({ name: "Linen Edit", slug: "", description: "", is_visible: true, sort_order: "", seo_title: "", seo_description: "", ...over });

  it("makes the web address from the name and defaults the position", () => {
    const r = collectionSchema.safeParse(c());
    expect(r.success && r.data).toMatchObject({ slug: "linen-edit", sort_order: 0, seo_title: null });
  });

  it("refuses the reserved address and odd positions", () => {
    const r = collectionSchema.safeParse(c({ slug: "all", sort_order: "1.5" }));
    const paths = r.success ? [] : r.error.issues.map((i) => i.path[0]);
    expect(paths).toEqual(["sort_order"]);
    const reserved = collectionSchema.safeParse(c({ slug: "All" }));
    expect(reserved.success ? [] : reserved.error.issues.map((i) => i.path[0])).toEqual(["slug"]);
  });
});
