import Link from "next/link";
import { Suspense } from "react";
import { LinkButton } from "@/components/ui/button";
import { listOrders } from "@/database/account";
import { requireUser } from "@/features/auth/session";
import { formatINR } from "@/lib/money";
import { PAYMENT_STATUS_LABEL } from "@/lib/order-status";
import { AccountHeading, dateFormat, EmptyState, Skeleton, StatusPill } from "../ui";

export const metadata = { title: "Orders" };

async function Orders() {
  const user = await requireUser("/account/orders");
  const orders = await listOrders(user.id);
  if (!orders.length) {
    return (
      <EmptyState>
        <p>You have not placed any orders yet.</p>
        <LinkButton href="/collections/all" className="mt-6">Browse products</LinkButton>
      </EmptyState>
    );
  }
  return (
    <ul className="divide-y divide-line border-y border-line">
      {orders.map((o) => (
        <li key={o.id}>
          <Link href={`/account/orders/${o.order_number}`} className="grid grid-cols-2 gap-x-4 gap-y-2 py-5 hover:bg-paper-2/50 sm:grid-cols-[1.2fr_1fr_1fr_auto] sm:items-center sm:px-2">
            <span>
              <span className="block font-medium">{o.order_number}</span>
              <span className="text-sm text-ink-2">{dateFormat.format(new Date(o.created_at))} · {o.item_count} {o.item_count === 1 ? "item" : "items"}</span>
            </span>
            <span className="justify-self-end sm:justify-self-start"><StatusPill status={o.status} /></span>
            <span className="text-sm text-ink-2">Payment: {PAYMENT_STATUS_LABEL[o.payment_status]}</span>
            <span className="justify-self-end font-medium">{formatINR(o.total_paise)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function OrdersPage() {
  return (
    <>
      <AccountHeading title="Orders" />
      <Suspense fallback={<Skeleton className="h-64" />}>
        <Orders />
      </Suspense>
    </>
  );
}
