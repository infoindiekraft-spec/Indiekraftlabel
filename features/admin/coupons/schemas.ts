import { z } from "zod";
import { parseRupees } from "../products/format";
import { parseIstInput, parsePercent } from "./format";

const rupees = (label: string, required = false) =>
  z.string().transform((v, ctx) => {
    const paise = parseRupees(v);
    if (Number.isNaN(paise) || (paise != null && paise <= 0) || (required && paise == null)) {
      ctx.addIssue({ code: "custom", message: `Enter ${label} in rupees, like 500 or 499.50.` });
      return z.NEVER;
    }
    return paise;
  });

const limit = (label: string) =>
  z
    .string()
    .trim()
    .transform((v, ctx) => {
      if (!v) return null;
      if (!/^\d{1,7}$/.test(v) || Number(v) < 1) {
        ctx.addIssue({ code: "custom", message: `Enter ${label} as a whole number of 1 or more, or leave it empty for no limit.` });
        return z.NEVER;
      }
      return Number(v);
    });

const when = z.string().transform((v, ctx) => {
  const iso = parseIstInput(v);
  if (iso === undefined) {
    ctx.addIssue({ code: "custom", message: "Enter a date and time." });
    return z.NEVER;
  }
  return iso;
});

export const couponSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9_-]{3,32}$/, "Use 3 to 32 letters, numbers, hyphens or underscores."),
    description: z.string().trim().max(200, "Keep the note to 200 characters.").transform((v) => v || null),
    discount_type: z.enum(["percent", "fixed"]),
    value: z.string(),
    max_discount_paise: rupees("the most it can take off"),
    min_cart_paise: rupees("the minimum order"),
    starts_at: when,
    expires_at: when,
    usage_limit_total: limit("the total uses"),
    usage_limit_per_customer: limit("the uses per customer"),
    is_active: z.boolean(),
  })
  .transform((c, ctx) => {
    let value: number;
    if (c.discount_type === "percent") {
      value = parsePercent(c.value);
      if (Number.isNaN(value)) ctx.addIssue({ code: "custom", path: ["value"], message: "Enter a percentage from 0.01 to 100, like 10 or 12.5." });
    } else {
      const paise = parseRupees(c.value);
      value = paise ?? Number.NaN;
      if (Number.isNaN(value) || value <= 0) ctx.addIssue({ code: "custom", path: ["value"], message: "Enter the amount off in rupees, like 200." });
    }
    if (c.starts_at && c.expires_at && c.starts_at >= c.expires_at) {
      ctx.addIssue({ code: "custom", path: ["expires_at"], message: "The end must be after the start." });
    }
    return {
      ...c,
      value,
      // A cap only means something on a percentage.
      max_discount_paise: c.discount_type === "percent" ? c.max_discount_paise : null,
      min_cart_paise: c.min_cart_paise ?? 0,
    };
  });

export type CouponInput = z.infer<typeof couponSchema>;
