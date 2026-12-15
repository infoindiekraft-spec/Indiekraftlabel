import { z } from "zod";
import { INDIAN_STATES, normaliseIndianMobile } from "@/lib/india";

const mobile = z
  .string()
  .trim()
  .transform((v, ctx) => {
    const n = normaliseIndianMobile(v);
    if (!n) {
      ctx.addIssue({ code: "custom", message: "Enter a 10-digit Indian mobile number." });
      return z.NEVER;
    }
    return n;
  });

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `Use at most ${max} characters.` })
    .transform((v) => (v === "" ? null : v));

export const profileSchema = z.object({
  full_name: optionalText(120),
  phone: z
    .string()
    .trim()
    .transform((v, ctx) => {
      if (v === "") return null;
      const n = normaliseIndianMobile(v);
      if (!n) {
        ctx.addIssue({ code: "custom", message: "Enter a 10-digit Indian mobile number." });
        return z.NEVER;
      }
      return n;
    }),
  marketing_opt_in: z.boolean(),
});

export const addressSchema = z.object({
  name: z.string().trim().min(1, { error: "Enter the recipient's name." }).max(120),
  phone: mobile,
  line1: z.string().trim().min(1, { error: "Enter the house number and street." }).max(200),
  line2: optionalText(200),
  landmark: optionalText(120),
  city: z.string().trim().min(1, { error: "Enter the city." }).max(80),
  state: z.enum(INDIAN_STATES, { error: "Choose a state." }),
  pincode: z.string().trim().regex(/^[1-9][0-9]{5}$/, { error: "Enter a 6-digit PIN code." }),
  is_default: z.boolean(),
});

export const idSchema = z.uuid();
