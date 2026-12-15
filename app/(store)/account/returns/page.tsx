import Link from "next/link";
import { Suspense } from "react";
import { listReturns } from "@/database/account";
import { requireUser } from "@/features/auth/session";
import { formatINR } from "@/lib/money";
import { RETURN_STATUS_LABEL } from "@/lib/order-status";
import { AccountHeading, dateFormat, EmptyState, Skeleton } from "../ui";

export const metadata = { title: "Returns" };

async function Returns() {
  const user = await requireUser("/account/returns");
  const returns = await listReturns(user.id);
  if (!returns.length) return <EmptyState>You have no return requests.</EmptyState>;
  return (
    <ul className="divide-y divide-line border-y border-line">
      {returns.map((r) => (
        <li key={r.id} className="grid grid-cols-1 gap-1 py-5 sm:grid-cols-[1fr_auto]">
          <div>
            <p className="font-medium">{r.order_items?.product_name} <span className="font-normal text-ink-2">· {r.order_items?.colour} · {r.order_items?.size} · Qty {r.quantity}</span></p>
            <p className="text-sm text-ink-2">
              Order <Link href={`/account/orders/${r.orders.order_number}`} className="underline underline-offset-4">{r.orders.order_number}</Link> · Requested {dateFormat.format(new Date(r.created_at))}
            </p>
          </div>
          <div className="text-sm sm:text-right">
            <p>{RETURN_STATUS_LABEL[r.status]}</p>
            {r.refund_amount_paise != null ? <p className="text-ink-2">Refund {formatINR(r.refund_amount_paise)}</p> : null}
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function ReturnsPage() {
  return (
    <>
      <AccountHeading
        title="Returns"
        intro={<>To start a return, <Link href="/contact" className="text-ink underline underline-offset-4">contact us</Link> with your order number. See the <Link href="/return-policy" className="text-ink underline underline-offset-4">return policy</Link>.</>}
      />
      <Suspense fallback={<Skeleton className="h-40" />}>
        <Returns />
      </Suspense>
    </>
  );
}
