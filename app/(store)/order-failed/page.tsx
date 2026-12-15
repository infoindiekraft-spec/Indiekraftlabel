import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { Container } from "@/components/ui/container";
import { RESERVATION_EXPIRED_REASON } from "@/database/orders";
import { RetryPayment } from "@/features/checkout/retry-payment";
import { loadAccessibleOrder } from "@/features/orders/load";
import { orderOutcome } from "@/features/orders/outcome";
import { OrderSummary } from "@/features/orders/order-summary";

export const metadata: Metadata = { title: "Order not completed", robots: { index: false } };

function Heading({ children }: { children: ReactNode }) {
  return <h1 className="font-display text-display-l">{children}</h1>;
}

const timeFormat = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

async function Failed({ searchParams }: { searchParams: PageProps<"/order-failed">["searchParams"] }) {
  const { order: number } = await searchParams;
  const order = await loadAccessibleOrder(number);
  if (!order) {
    return (
      <>
        <Heading>Payment not completed</Heading>
        <p className="mt-6 max-w-xl text-ink-2">
          We couldn&apos;t find that order in this browser.{" "}
          <Link href="/cart" className="text-ink underline underline-offset-4">
            Go to your cart
          </Link>
          .
        </p>
      </>
    );
  }
  const outcome = orderOutcome(order, RESERVATION_EXPIRED_REASON);
  if (outcome.kind === "paid") {
    redirect(`/order-success?order=${encodeURIComponent(order.order_number)}`);
  }
  if (outcome.kind !== "unpaid") {
    const sentence =
      outcome.kind === "expired"
        ? `Order ${order.order_number} was cancelled because it wasn't paid in time.`
        : outcome.kind === "cancelled_unpaid"
          ? `Order ${order.order_number} was cancelled before it was paid.`
          : `Order ${order.order_number} has been cancelled.`;
    return (
      <>
        <Heading>{outcome.kind === "expired" ? "Payment not completed" : "Order cancelled"}</Heading>
        <p className="mt-4 text-lg" role="status">
          {sentence}
        </p>
        <p className="mt-2 text-ink-2">{outcome.money}</p>
        {outcome.kind === "cancelled_paid" ? (
          <p className="mt-2 text-ink-2">
            Questions? <Link href="/contact" className="text-ink underline underline-offset-4">Contact us</Link> and mention {order.order_number}.
          </p>
        ) : (
          <Link href="/cart" className="mt-8 inline-block underline underline-offset-4">
            Your cart is still saved. Check out again
          </Link>
        )}
      </>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div>
        <Heading>Payment not completed</Heading>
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
      <Suspense fallback={<div className="h-80 animate-pulse bg-paper-2" aria-busy="true" />}>
        <Failed searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}
