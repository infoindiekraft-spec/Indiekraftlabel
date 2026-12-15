import "server-only";
import { hmacSha256Hex, safeEqualHex } from "@/lib/hmac";
import type { PaymentProvider } from "./types";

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

  private async request<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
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
}
