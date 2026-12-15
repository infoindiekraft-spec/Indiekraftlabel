import "server-only";
import * as repo from "@/database/payments";
import { getPaymentProvider, type PaymentProvider } from "@/services/payments";
import type { ProviderPayment } from "@/services/payments/types";

/*
 * What to do once the provider says money moved. Shared by the browser callback path,
 * the webhook and reconciliation; every step is idempotent, so any of them may run first,
 * twice, or concurrently.
 */

export type SettleOutcome = repo.ConfirmOutcome | "refund_requested";

export type SettleDeps = {
  confirm: typeof repo.confirmPayment;
  getPayment: typeof repo.getPaymentByProviderOrderId;
  markRefund: typeof repo.markPaymentRefund;
  recordFailure: typeof repo.recordPaymentFailure;
  provider: () => PaymentProvider | null;
};

const defaults: SettleDeps = {
  confirm: repo.confirmPayment,
  getPayment: repo.getPaymentByProviderOrderId,
  markRefund: repo.markPaymentRefund,
  recordFailure: repo.recordPaymentFailure,
  provider: getPaymentProvider,
};

/**
 * Confirms a captured payment. If its order had already been cancelled (the customer paid
 * after the reservation ran out), the money is refunded in full through the provider.
 */
export async function settleCaptured(
  input: { providerOrderId: string; paymentId: string; amount: number; method: string | null },
  deps: SettleDeps = defaults,
): Promise<SettleOutcome> {
  const outcome = await deps.confirm(input);
  if (outcome !== "late_payment") return outcome;
  const payment = await deps.getPayment(input.providerOrderId);
  const provider = deps.provider();
  if (!payment || !provider || provider.name !== payment.provider) {
    throw new Error(`late payment ${input.paymentId} needs a manual refund: provider unavailable`);
  }
  const { refundId } = await provider.refundPayment(input.paymentId, input.amount, {
    reason: "Payment arrived after the order was cancelled",
  });
  await deps.markRefund(input.providerOrderId, refundId);
  return "refund_requested";
}

/**
 * Brings one provider order up to date from the provider's own records: confirms a captured
 * payment, captures an authorised one, records failures. Returns what it found.
 */
export async function reconcileProviderOrder(
  providerOrderId: string,
  deps: SettleDeps = defaults,
): Promise<"paid" | "failed" | "nothing"> {
  const provider = deps.provider();
  const payment = await deps.getPayment(providerOrderId);
  if (!provider || !payment || provider.name !== payment.provider) return "nothing";
  const attempts = await provider.fetchOrderPayments(providerOrderId);
  const paid = attempts.find((a) => a.status === "captured") ?? attempts.find((a) => a.status === "authorized");
  if (paid) {
    if (paid.status === "authorized") await provider.capturePayment(paid.id, paid.amount);
    await settleCaptured({ providerOrderId, paymentId: paid.id, amount: paid.amount, method: paid.method }, deps);
    return "paid";
  }
  const failed = attempts.filter((a): a is ProviderPayment => a.status === "failed").at(-1);
  if (failed) {
    await deps.recordFailure({
      providerOrderId,
      paymentId: failed.id,
      code: failed.errorCode ?? "PAYMENT_FAILED",
      description: failed.errorDescription ?? "Payment failed",
    });
    return "failed";
  }
  return "nothing";
}
