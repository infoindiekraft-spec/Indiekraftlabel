"use server";

import { z } from "zod";

const schema = z.object({
  pincode: z.string().trim().regex(/^[1-9][0-9]{5}$/, "Enter a valid 6-digit PIN code."),
});

export type PincodeState =
  | { status: "idle" }
  | { status: "invalid"; message: string }
  | { status: "unavailable"; pincode: string; message: string };

/**
 * Validates the PIN code. Real serviceability and delivery estimates come from
 * the shipping provider in P7.2; until then this says so instead of guessing.
 */
export async function checkPincode(_prev: PincodeState, formData: FormData): Promise<PincodeState> {
  const parsed = schema.safeParse({ pincode: formData.get("pincode") ?? "" });
  if (!parsed.success) {
    return { status: "invalid", message: parsed.error.issues[0]?.message ?? "Enter a valid PIN code." };
  }
  return {
    status: "unavailable",
    pincode: parsed.data.pincode,
    message: "Delivery estimates aren't available yet. They will appear here once shipping is connected.",
  };
}
