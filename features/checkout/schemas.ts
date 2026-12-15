import { z } from "zod";
import { addressSchema } from "@/features/account/schemas";

/** The delivery address typed at checkout (same rules as saved addresses). */
export const checkoutAddressSchema = addressSchema.omit({ is_default: true });

export const checkoutSchema = z.object({
  /** One per checkout page load: makes a repeated submission return the same order. */
  checkoutToken: z.uuid(),
  /** Guests only; signed-in customers use their account email. */
  email: z
    .string()
    .trim()
    .transform((v) => (z.email().max(254).safeParse(v).success ? v.toLowerCase() : undefined))
    .optional(),
  /** A saved address (signed in), or a new one. */
  addressId: z.uuid().optional(),
  address: z.unknown().optional(),
  saveAddress: z.boolean().default(false),
});

export type CheckoutInput = z.input<typeof checkoutSchema>;
export type CheckoutAddressInput = z.input<typeof checkoutAddressSchema>;
