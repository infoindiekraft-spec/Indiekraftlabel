import "server-only";
import { randomBytes } from "node:crypto";
import { hmacSha256Hex, safeEqualHex } from "@/lib/hmac";
import type { PaymentProvider } from "./types";

/**
 * TEST/MOCK payment provider for local development and automated tests when no Razorpay
 * keys are configured. It follows the Razorpay contract (provider order id, payment id,
 * HMAC-SHA256 signature over `order_id|payment_id`) so the verification and confirmation
 * code under test is the real code. No money moves. Never enabled on a production
 * deployment (see getPaymentProvider).
 */
const MOCK_SECRET = "indiekraft-mock-payments-not-a-secret";

export class MockPaymentProvider implements PaymentProvider {
  readonly name = "mock" as const;
  readonly keyId = null;

  async createOrder() {
    return { providerOrderId: `mock_order_${randomBytes(9).toString("base64url")}` };
  }

  verifyCheckoutSignature({ providerOrderId, paymentId, signature }: { providerOrderId: string; paymentId: string; signature: string }) {
    return safeEqualHex(hmacSha256Hex(MOCK_SECRET, `${providerOrderId}|${paymentId}`), signature);
  }

  // The mock keeps no state of its own: the database is the only record, so there is nothing
  // to reconcile, captures are no-ops and refunds succeed with a labelled id.
  async fetchOrderPayments() {
    return [];
  }

  async capturePayment() {}

  async refundPayment() {
    return { refundId: `mock_rfnd_${randomBytes(9).toString("base64url")}` };
  }

  /** The mock "gateway": what Razorpay Checkout would hand back after a successful payment. */
  pay(providerOrderId: string): { paymentId: string; signature: string } {
    const paymentId = `mock_pay_${randomBytes(9).toString("base64url")}`;
    return { paymentId, signature: hmacSha256Hex(MOCK_SECRET, `${providerOrderId}|${paymentId}`) };
  }
}
