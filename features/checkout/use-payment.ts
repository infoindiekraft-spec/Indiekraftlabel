"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { cartActions } from "@/features/cart/cart-store";
import { mockGateway, reportPaymentFailure, startPayment, verifyPayment } from "./payment-actions";

type RazorpayResponse = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type RazorpayFailure = { error?: { code?: string; description?: string; metadata?: { payment_id?: string } } };
type RazorpayInstance = { open(): void; on(event: "payment.failed", cb: (r: RazorpayFailure) => void): void };
declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

const SCRIPT = "https://checkout.razorpay.com/v1/checkout.js";

function loadCheckoutScript(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Razorpay Checkout could not be loaded"));
    document.head.appendChild(s);
  });
}

export type MockPrompt = { orderNumber: string; providerOrderId: string; amount: number };

/** Opens payment for a placed order and follows it to the success or failed page. */
export function usePayment() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mock, setMock] = useState<MockPrompt | null>(null);

  const failedPage = (n: string) => router.push(`/order-failed?order=${encodeURIComponent(n)}`);

  async function finish(orderNumber: string, providerOrderId: string, paymentId: string, signature: string) {
    const result = await verifyPayment({ orderNumber, providerOrderId, paymentId, signature });
    void cartActions.refresh();
    if (result.ok) router.push(`/order-success?order=${encodeURIComponent(result.orderNumber)}`);
    else failedPage(orderNumber);
  }

  async function pay(orderNumber: string) {
    setBusy(true);
    setError(null);
    try {
      const r = await startPayment({ orderNumber });
      if (!r.ok) {
        if (r.state === "paid") router.push(`/order-success?order=${encodeURIComponent(orderNumber)}`);
        else setError(r.message);
        setBusy(false);
        return;
      }
      const { start, prefill } = r;
      if (start.provider === "mock") {
        setMock({ orderNumber, providerOrderId: start.providerOrderId, amount: start.amount });
        return;
      }
      await loadCheckoutScript();
      const rzp = new window.Razorpay!({
        key: start.keyId,
        amount: start.amount,
        currency: start.currency,
        order_id: start.providerOrderId,
        name: "Indiekraft",
        description: `Order ${orderNumber}`,
        prefill: { name: prefill.name ?? undefined, email: prefill.email, contact: prefill.contact },
        notes: { order_number: orderNumber },
        theme: { color: "#1B1B1B" },
        handler: (resp: RazorpayResponse) =>
          void finish(orderNumber, resp.razorpay_order_id, resp.razorpay_payment_id, resp.razorpay_signature),
        modal: {
          // Closed without paying: the order stays reserved and can be paid from the failed page.
          ondismiss: () => failedPage(orderNumber),
        },
      });
      // Razorpay keeps its window open after a failure so the customer can try again there.
      rzp.on("payment.failed", (resp) => {
        void reportPaymentFailure({
          orderNumber,
          providerOrderId: start.providerOrderId,
          paymentId: resp.error?.metadata?.payment_id ?? null,
          code: resp.error?.code,
          description: resp.error?.description,
        });
      });
      rzp.open();
    } catch {
      setError("We couldn't open the payment window. Check your connection and try again.");
      setBusy(false);
    }
  }

  async function mockPay(outcome: "success" | "failure") {
    if (!mock) return;
    const r = await mockGateway({ orderNumber: mock.orderNumber, providerOrderId: mock.providerOrderId, outcome });
    if (r.ok) return finish(mock.orderNumber, mock.providerOrderId, r.paymentId, r.signature);
    await reportPaymentFailure({ orderNumber: mock.orderNumber, providerOrderId: mock.providerOrderId, code: r.code, description: r.description });
    failedPage(mock.orderNumber);
  }

  function mockCancel() {
    if (!mock) return;
    const n = mock.orderNumber;
    setMock(null);
    failedPage(n);
  }

  return { pay, busy, error, mock, mockPay, mockCancel };
}
