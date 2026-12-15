// @vitest-environment node
import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
// The modules under test import the database layer; these tests inject fakes instead.
vi.mock("@/database/payments", () => ({
  confirmPayment: vi.fn(),
  getPaymentByProviderOrderId: vi.fn(),
  markPaymentRefund: vi.fn(),
  recordPaymentFailure: vi.fn(),
  markPaymentRefunded: vi.fn(),
}));
vi.mock("@/services/payments", () => ({ getPaymentProvider: () => null }));

const { settleCaptured, reconcileProviderOrder } = await import("@/features/payments/settle");
const { minimalPayload } = await import("@/features/payments/razorpay-webhook");
const { verifyWebhookSignature } = await import("@/services/payments/razorpay");
import type { SettleDeps } from "@/features/payments/settle";
import type { PaymentProvider, ProviderPayment } from "@/services/payments/types";

function fakeProvider(attempts: ProviderPayment[] = []): PaymentProvider & { captured: string[]; refunded: string[] } {
  const captured: string[] = [];
  const refunded: string[] = [];
  return {
    name: "razorpay",
    keyId: "rzp_test_x",
    captured,
    refunded,
    createOrder: async () => ({ providerOrderId: "order_1" }),
    verifyCheckoutSignature: () => true,
    fetchOrderPayments: async () => attempts,
    capturePayment: async (id) => void captured.push(id),
    refundPayment: async (id) => {
      refunded.push(id);
      return { refundId: "rfnd_1" };
    },
  };
}

function deps(provider: PaymentProvider | null, outcome: "confirmed" | "already_confirmed" | "late_payment" = "confirmed") {
  const calls = { confirm: [] as unknown[], refund: [] as unknown[], failure: [] as unknown[] };
  const d: SettleDeps = {
    confirm: async (input) => {
      calls.confirm.push(input);
      return outcome;
    },
    getPayment: async () => ({ id: "p1", order_id: "o1", provider: "razorpay", amount_paise: 100000, status: "created" }),
    markRefund: async (...args) => void calls.refund.push(args),
    recordFailure: async (input) => void calls.failure.push(input),
    provider: () => provider,
  };
  return { d, calls };
}

const attempt = (over: Partial<ProviderPayment>): ProviderPayment => ({
  id: "pay_1",
  status: "captured",
  amount: 100000,
  method: "upi",
  errorCode: null,
  errorDescription: null,
  ...over,
});

describe("settleCaptured", () => {
  it("confirms a captured payment", async () => {
    const { d, calls } = deps(fakeProvider());
    expect(await settleCaptured({ providerOrderId: "order_1", paymentId: "pay_1", amount: 100000, method: "upi" }, d)).toBe("confirmed");
    expect(calls.refund).toHaveLength(0);
  });

  it("refunds a payment that arrived after the order was cancelled", async () => {
    const provider = fakeProvider();
    const { d, calls } = deps(provider, "late_payment");
    expect(await settleCaptured({ providerOrderId: "order_1", paymentId: "pay_1", amount: 100000, method: null }, d)).toBe("refund_requested");
    expect(provider.refunded).toEqual(["pay_1"]);
    expect(calls.refund).toEqual([["order_1", "rfnd_1"]]);
  });

  it("refuses to guess when the provider for a late payment is not available", async () => {
    const { d } = deps(null, "late_payment");
    await expect(settleCaptured({ providerOrderId: "order_1", paymentId: "pay_1", amount: 1, method: null }, d)).rejects.toThrow(/manual refund/);
  });
});

describe("reconcileProviderOrder", () => {
  it("confirms an order the provider says was paid", async () => {
    const { d, calls } = deps(fakeProvider([attempt({ id: "pay_f", status: "failed" }), attempt({ id: "pay_ok" })]));
    expect(await reconcileProviderOrder("order_1", d)).toBe("paid");
    expect(calls.confirm).toEqual([{ providerOrderId: "order_1", paymentId: "pay_ok", amount: 100000, method: "upi" }]);
  });

  it("captures an authorised payment, then confirms it", async () => {
    const provider = fakeProvider([attempt({ id: "pay_auth", status: "authorized" })]);
    const { d, calls } = deps(provider);
    expect(await reconcileProviderOrder("order_1", d)).toBe("paid");
    expect(provider.captured).toEqual(["pay_auth"]);
    expect(calls.confirm).toHaveLength(1);
  });

  it("records the latest failure when nothing was paid", async () => {
    const { d, calls } = deps(fakeProvider([attempt({ id: "pay_f1", status: "failed", errorCode: "BAD_REQUEST_ERROR", errorDescription: "Declined" })]));
    expect(await reconcileProviderOrder("order_1", d)).toBe("failed");
    expect(calls.failure).toEqual([{ providerOrderId: "order_1", paymentId: "pay_f1", code: "BAD_REQUEST_ERROR", description: "Declined" }]);
  });

  it("does nothing without attempts, or when the payment belongs to another provider", async () => {
    expect(await reconcileProviderOrder("order_1", deps(fakeProvider()).d)).toBe("nothing");
    const other = { ...fakeProvider([attempt({})]), name: "mock" as const };
    expect(await reconcileProviderOrder("order_1", deps(other).d)).toBe("nothing");
  });
});

describe("webhooks", () => {
  it("verifies the signature over the exact raw body", () => {
    const body = '{"event":"payment.captured"}';
    const sig = createHmac("sha256", "whsec").update(body).digest("hex");
    expect(verifyWebhookSignature(body, sig, "whsec")).toBe(true);
    expect(verifyWebhookSignature(`${body} `, sig, "whsec")).toBe(false);
    expect(verifyWebhookSignature(body, sig, "other")).toBe(false);
    expect(verifyWebhookSignature(body, "", "whsec")).toBe(false);
  });

  it("keeps no card, VPA, email or phone from an event", () => {
    const stored = minimalPayload({
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_1", order_id: "order_1", amount: 100, currency: "INR", status: "captured", method: "card",
            card: { last4: "1111", network: "Visa" }, vpa: "x@upi", email: "a@b.c", contact: "+919999999999",
          } as never,
        },
      },
    });
    const text = JSON.stringify(stored);
    for (const secret of ["1111", "x@upi", "a@b.c", "9999999999"]) expect(text).not.toContain(secret);
    expect(stored.payment).toMatchObject({ id: "pay_1", order_id: "order_1", amount: 100, status: "captured", method: "card" });
  });
});
