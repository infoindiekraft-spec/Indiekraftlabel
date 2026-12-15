import { z } from "zod";
import { parseRupees } from "../products/format";

/*
 * Store settings form (unit-tested). Percentages are typed as "5" or "12.5" and stored in basis
 * points; rupee amounts are stored in paise. Empty optional fields mean "none".
 */

const percent = (label: string) =>
  z
    .string()
    .trim()
    .transform((v, ctx) => {
      const t = v.replace(/%$/, "").trim();
      if (!/^\d{1,3}(\.\d{1,2})?$/.test(t) || Number(t) > 100) {
        ctx.addIssue({ code: "custom", message: `Enter the ${label} as a percentage from 0 to 100.` });
        return z.NEVER;
      }
      return Math.round(Number(t) * 100);
    });

const rupees = (label: string) =>
  z
    .string()
    .trim()
    .transform((v, ctx): number => {
      const paise = parseRupees(v);
      if (paise === null || Number.isNaN(paise)) {
        ctx.addIssue({ code: "custom", message: `Enter the ${label} in rupees.` });
        return z.NEVER;
      }
      return paise;
    });

const optionalRupees = (label: string) =>
  z
    .string()
    .trim()
    .transform((v, ctx): number | null => {
      const paise = parseRupees(v);
      if (paise === null) return null;
      if (Number.isNaN(paise)) {
        ctx.addIssue({ code: "custom", message: `Enter the ${label} in rupees, or leave it empty.` });
        return z.NEVER;
      }
      return paise;
    });

export const settingsSchema = z
  .object({
    prices_include_gst: z.boolean(),
    gst_low_rate_bp: percent("lower GST rate"),
    gst_high_rate_bp: percent("higher GST rate"),
    gst_threshold_paise: rupees("price limit for the lower rate"),
    shipping_fee_paise: rupees("shipping fee"),
    free_shipping_min_paise: optionalRupees("free-shipping amount"),
    return_window_days: z
      .string()
      .trim()
      .transform((v, ctx) => {
        if (v === "") return null;
        if (!/^\d{1,3}$/.test(v) || Number(v) < 1 || Number(v) > 365) {
          ctx.addIssue({ code: "custom", message: "Enter a number of days from 1 to 365, or leave it empty to keep online returns off." });
          return z.NEVER;
        }
        return Number(v);
      }),
  })
  .refine((s) => s.gst_low_rate_bp <= s.gst_high_rate_bp, { path: ["gst_high_rate_bp"], message: "The higher rate can't be below the lower rate." });

export const roleSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter the email address of their account."),
  role: z.enum(["staff", "admin"]),
});
