"use client";

import { FormMessage } from "@/features/auth/components/form-parts";
import { formatINR } from "@/lib/money";
import { MockGateway } from "./mock-gateway";
import { usePayment } from "./use-payment";

export function RetryPayment({ orderNumber, total }: { orderNumber: string; total: number }) {
  const payment = usePayment();
  return (
    <div className="space-y-3">
      {payment.error ? <FormMessage tone="error">{payment.error}</FormMessage> : null}
      <button
        type="button"
        onClick={() => void payment.pay(orderNumber)}
        disabled={payment.busy}
        className="flex h-12 w-full items-center justify-center bg-olive text-micro uppercase tracking-[0.12em] text-paper hover:bg-ink disabled:opacity-40"
      >
        {payment.busy ? "Opening payment…" : `Try again · ${formatINR(total)}`}
      </button>
      {payment.mock ? <MockGateway prompt={payment.mock} onPay={payment.mockPay} onCancel={payment.mockCancel} /> : null}
    </div>
  );
}
