import "server-only";
import { hmacSha256Hex, safeEqualHex } from "@/lib/hmac";
import type { PaymentProvider, ProviderPayment } from "./types";

const API = "https://api.razorpay.com/v1";

export class RazorpayError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "RazorpayError";
  }
}

/** Razorpay Standard Checkout over its REST API (no SDK; only the calls we need). */
export class RazorpayProvider implements PaymentProvider {
  readonly name = "razorpay" as const;

  constructor(
    readonly keyId: string,
    private readonly keySecret: string,
  ) {}

  /**
   * Calls the API. Reads (GET) are retried on network errors and 5xx with backoff; writes are
   * not (Razorpay order creation and refunds are not idempotent), their callers retry safely.
   */
  private async request<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
    const attempts = method === "GET" ? 3 : 1;
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.once<T>(method, path, body);
      } catch (e) {
        const retryable = !(e instanceof RazorpayError) || e.status >= 500;
        if (attempt >= attempts || !retryable) throw e;
        await new Promise((r) => setTimeout(r, 300 * 3 ** (attempt - 1)));
      }
    }
  }

  private async once<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${API}${path}`, {
      method,
      headers: {
        Authorization: `Basic ${Buffer.from(`${this.keyId}:${this.keySecret}`).toString("base64")}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    const json = (await res.json().catch(() => null)) as { error?: { description?: string } } | null;
    if (!res.ok) {
      // Razorpay error descriptions contain no secrets; keep them for the server log.
      throw new RazorpayError(`Razorpay ${method} ${path}: ${res.status} ${json?.error?.description ?? ""}`.trim(), res.status);
    }
    return json as T;
  }

  async createOrder(input: { amount: number; receipt: string; notes: Record<string, string> }) {
    const order = await this.request<{ id: string; amount: number; currency: string }>("POST", "/orders", {
      amount: input.amount,
      currency: "INR",
      receipt: input.receipt.slice(0, 40),
      notes: input.notes,
    });
    if (order.amount !== input.amount || order.currency !== "INR") {
      throw new RazorpayError("Razorpay order amount or currency does not match", 502);
    }
    return { providerOrderId: order.id };
  }

  verifyCheckoutSignature({ providerOrderId, paymentId, signature }: { providerOrderId: string; paymentId: string; signature: string }) {
    return safeEqualHex(hmacSha256Hex(this.keySecret, `${providerOrderId}|${paymentId}`), signature);
  }

  async fetchOrderPayments(providerOrderId: string): Promise<ProviderPayment[]> {
    const res = await this.request<{ items: RazorpayPaymentEntity[] }>("GET", `/orders/${encodeURIComponent(providerOrderId)}/payments`);
    return res.items.map(toProviderPayment);
  }

  async capturePayment(paymentId: string, amount: number) {
    try {
      await this.request("POST", `/payments/${encodeURIComponent(paymentId)}/capture`, { amount, currency: "INR" });
    } catch (e) {
      // Already captured (automatic capture is on): nothing to do.
      if (e instanceof RazorpayError && e.status === 400 && /already been captured/i.test(e.message)) return;
      throw e;
    }
  }

  async refundPayment(paymentId: string, amount: number, notes: Record<string, string>) {
    const refund = await this.request<{ id: string }>("POST", `/payments/${encodeURIComponent(paymentId)}/refund`, {
      amount,
      speed: "normal",
      notes,
    });
    return { refundId: refund.id };
  }
}

/** The parts of a Razorpay payment entity we use (webhooks and the payments API share it). */
export type RazorpayPaymentEntity = {
  id: string;
  order_id: string | null;
  amount: number;
  currency: string;
  status: ProviderPayment["status"];
  method?: string | null;
  error_code?: string | null;
  error_description?: string | null;
};

export function toProviderPayment(p: RazorpayPaymentEntity): ProviderPayment {
  return {
    id: p.id,
    status: p.status,
    amount: p.amount,
    method: p.method ?? null,
    errorCode: p.error_code ?? null,
    errorDescription: p.error_description ?? null,
  };
}

/** Webhook signature: HMAC-SHA256 of the raw request body with the webhook secret, hex. */
export function verifyWebhookSignature(rawBody: string, signature: string, webhookSecret: string): boolean {
  return safeEqualHex(hmacSha256Hex(webhookSecret, rawBody), signature);
}
