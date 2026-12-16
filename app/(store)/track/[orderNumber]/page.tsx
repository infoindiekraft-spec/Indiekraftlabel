import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Container } from "@/components/ui/container";
import { loadAccessibleOrder } from "@/features/orders/load";
import { trackingFor } from "@/features/shipping/tracking";
import { TrackingView } from "@/features/shipping/tracking-view";
import { isSupabaseConfigured } from "@/lib/env.public";

export const metadata: Metadata = { title: "Order tracking", robots: { index: false } };

/** Tracking for the order's signed-in owner or the browser that placed it; others get not found. */
async function Tracking({ params }: { params: PageProps<"/track/[orderNumber]">["params"] }) {
  const { orderNumber } = await params;
  if (!isSupabaseConfigured()) notFound();
  const order = await loadAccessibleOrder(orderNumber);
  if (!order || order.status === "pending_payment" || order.status === "payment_failed") notFound();
  return <TrackingView data={await trackingFor(order)} />;
}

export default function TrackOrderPage({ params }: PageProps<"/track/[orderNumber]">) {
  return (
    <Container className="py-10 md:py-16">
      <div className="max-w-2xl">
        <h1 className="sr-only">Order tracking</h1>
        <Suspense fallback={<div className="h-64 animate-pulse bg-paper-2" aria-busy="true" aria-label="Loading tracking" />}>
          <Tracking params={params} />
        </Suspense>
        <p className="mt-12 text-sm text-ink-2">
          Questions about this delivery? <Link href="/contact" className="underline underline-offset-4">Contact us</Link>.
        </p>
      </div>
    </Container>
  );
}
