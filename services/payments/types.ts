/** What the browser needs to open the payment window. */
export type PaymentStart = {
  provider: "razorpay" | "mock";
  /** Razorpay key id (public). Null for the mock provider. */
  keyId: string | null;
  providerOrderId: string;
  amount: number;
  currency: "INR";
};

export interface PaymentProvider {
  readonly name: "razorpay" | "mock";
  /** Public key id for Checkout, or null. */
  readonly keyId: string | null;
  /** Creates the provider-side order for an amount in paise. */
  createOrder(input: { amount: number; receipt: string; notes: Record<string, string> }): Promise<{ providerOrderId: string }>;
  /** Checks the signature Checkout returns: HMAC-SHA256 of `order_id|payment_id` with the key secret. */
  verifyCheckoutSignature(input: { providerOrderId: string; paymentId: string; signature: string }): boolean;
}
