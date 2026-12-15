import "server-only";
import { optionalServerEnv } from "@/lib/env.server";
import { MockPaymentProvider } from "./mock";
import { RazorpayProvider } from "./razorpay";
import type { PaymentProvider } from "./types";

export type { PaymentProvider, PaymentStart } from "./types";
export { MockPaymentProvider } from "./mock";

/**
 * The payment provider for this deployment:
 * - Razorpay when RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are set;
 * - otherwise the labelled mock, only when PAYMENTS_MOCK=true and not on a Vercel
 *   production deployment;
 * - otherwise none (checkout says online payment is not configured).
 */
export function getPaymentProvider(): PaymentProvider | null {
  const keyId = optionalServerEnv("RAZORPAY_KEY_ID");
  const keySecret = optionalServerEnv("RAZORPAY_KEY_SECRET");
  if (keyId && keySecret) return new RazorpayProvider(keyId, keySecret);
  if (optionalServerEnv("PAYMENTS_MOCK") === "true" && optionalServerEnv("VERCEL_ENV") !== "production") {
    return new MockPaymentProvider();
  }
  return null;
}
