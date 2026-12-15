import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Container } from "@/components/ui/container";
import { loadAccessibleOrder } from "@/features/orders/load";
import { OrderSummary } from "@/features/orders/order-summary";

export const metadata: Metadata = { title: "Order confirmed", robots: { index: false } };

async function Success({ searchParams }: { searchParams: PageProps<"/order-success">["searchParams"] }) {
  const { order: number } = await searchParams;
  const order = await loadAccessibleOrder(number);
  if (!order) {
    return (
      <p className="mt-6 max-w-xl text-ink-2">
        We couldn&apos;t find that order in this browser. If you placed it while signed in, find it under{" "}
        <Link href="/account/orders" className="text-ink underline underline-offset-4">
          your orders
        </Link>
        .
      </p>
    );
  }
  // Unpaid, cancelled or refunded-after-cancellation orders belong on the failed page.
  if (["pending_payment", "payment_failed", "cancelled", "refund_initiated", "refunded"].includes(order.status)) {
    redirect(`/order-failed?order=${encodeURIComponent(order.order_number)}`);
  }
  return (
    <>
      <p className="mt-4 text-lg" role="status">
        Thank you. Order <span className="font-medium">{order.order_number}</span> is confirmed and paid.
      </p>
      <p className="mt-2 text-ink-2">Contact email: {order.email}</p>
      <div className="mt-10">
        <OrderSummary order={order} />
      </div>
      <div className="mt-10 flex flex-wrap gap-6 text-sm">
        {order.user_id ? (
          <Link href={`/account/orders/${order.order_number}`} className="underline underline-offset-4">
            View this order in your account
          </Link>
        ) : null}
        <Link href="/collections/all" className="underline underline-offset-4">
          Continue shopping
        </Link>
      </div>
    </>
  );
}

export default function OrderSuccessPage({ searchParams }: PageProps<"/order-success">) {
  return (
    <Container className="py-10 md:py-16">
      <h1 className="font-display text-display-l">Order confirmed</h1>
      <Suspense fallback={<div className="mt-8 h-64 animate-pulse bg-paper-2" aria-busy="true" />}>
        <Success searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}
