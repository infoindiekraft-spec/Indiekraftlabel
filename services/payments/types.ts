/** What the browser needs to open the payment window. */
export type PaymentStart = {
  provider: "razorpay" | "mock";
  /** Razorpay key id (public). Null for the mock provider. */
  keyId: string | null;
  providerOrderId: string;
  amount: number;
  currency: "INR";
};

/** A payment attempt as the provider reports it. */
export type ProviderPayment = {
  id: string;
  status: "created" | "authorized" | "captured" | "refunded" | "failed";
  amount: number;
  method: string | null;
  errorCode: string | null;
  errorDescription: string | null;
};

export interface PaymentProvider {
  readonly name: "razorpay" | "mock";
  /** Public key id for Checkout, or null. */
  readonly keyId: string | null;
  /** Creates the provider-side order for an amount in paise. */
  createOrder(input: { amount: number; receipt: string; notes: Record<string, string> }): Promise<{ providerOrderId: string }>;
  /** Checks the signature Checkout returns: HMAC-SHA256 of `order_id|payment_id` with the key secret. */
  verifyCheckoutSignature(input: { providerOrderId: string; paymentId: string; signature: string }): boolean;
  /** Every payment attempt on a provider order (for reconciliation). */
  fetchOrderPayments(providerOrderId: string): Promise<ProviderPayment[]>;
  /** Captures an authorised payment (when the account does not capture automatically). */
  capturePayment(paymentId: string, amount: number): Promise<void>;
  /** Refunds a captured payment in full. */
  refundPayment(paymentId: string, amount: number, notes: Record<string, string>): Promise<{ refundId: string }>;
}
