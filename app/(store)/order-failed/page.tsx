import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Container } from "@/components/ui/container";
import { RetryPayment } from "@/features/checkout/retry-payment";
import { loadAccessibleOrder } from "@/features/orders/load";
import { OrderSummary } from "@/features/orders/order-summary";

export const metadata: Metadata = { title: "Payment not completed", robots: { index: false } };

const UNPAID = new Set(["pending_payment", "payment_failed"]);
// Unpaid orders that were cancelled; a late payment on one is refunded.
const CANCELLED = new Set(["cancelled", "refund_initiated", "refunded"]);
const REFUND_NOTE: Partial<Record<string, string>> = {
  captured: "A payment for it arrived late. It will be refunded in full to the original payment method.",
  refund_pending: "A payment for it arrived late. A full refund to the original payment method has been started; banks usually take 5–7 working days.",
  refunded: "A payment for it arrived late and has been refunded in full to the original payment method.",
};

const timeFormat = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

async function Failed({ searchParams }: { searchParams: PageProps<"/order-failed">["searchParams"] }) {
  const { order: number } = await searchParams;
  const order = await loadAccessibleOrder(number);
  if (!order) {
    return (
      <p className="mt-6 max-w-xl text-ink-2">
        We couldn&apos;t find that order in this browser.{" "}
        <Link href="/cart" className="text-ink underline underline-offset-4">
          Go to your cart
        </Link>
        .
      </p>
    );
  }
  if (!UNPAID.has(order.status) && !CANCELLED.has(order.status)) {
    redirect(`/order-success?order=${encodeURIComponent(order.order_number)}`);
  }

  if (CANCELLED.has(order.status)) {
    return (
      <>
        <p className="mt-4 text-lg" role="status">
          Order {order.order_number} was cancelled because it wasn&apos;t paid in time.
        </p>
        <p className="mt-2 text-ink-2">{REFUND_NOTE[order.payment_status] ?? "No money was taken."}</p>
        <Link href="/cart" className="mt-8 inline-block underline underline-offset-4">
          Your cart is still saved. Check out again
        </Link>
      </>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div>
        <p className="mt-4 text-lg" role="status">
          Payment for order {order.order_number} was not completed.
        </p>
        <p className="mt-2 text-ink-2">
          {order.reservation_expires_at
            ? `Your items are held until ${timeFormat.format(new Date(order.reservation_expires_at))} (IST). `
            : ""}
          If money was taken, the order will be confirmed automatically; you won&apos;t be charged twice.
        </p>
        <div className="mt-10">
          <OrderSummary order={order} />
        </div>
      </div>
      <aside className="space-y-4">
        <RetryPayment orderNumber={order.order_number} total={order.total_paise} />
        <Link href="/cart" className="block text-center text-sm underline underline-offset-4">
          Back to cart
        </Link>
      </aside>
    </div>
  );
}

export default function OrderFailedPage({ searchParams }: PageProps<"/order-failed">) {
  return (
    <Container className="py-10 md:py-16">
      <h1 className="font-display text-display-l">Payment not completed</h1>
      <Suspense fallback={<div className="mt-8 h-64 animate-pulse bg-paper-2" aria-busy="true" />}>
        <Failed searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}
