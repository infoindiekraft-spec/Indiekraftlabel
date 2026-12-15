import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SampleBadge } from "@/components/ui/container";
import { getOrderByNumber } from "@/database/account";
import { requireUser } from "@/features/auth/session";
import { OrderProgress } from "@/features/orders/order-progress";
import { formatINR } from "@/lib/money";
import { ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL, SHIPMENT_STATUS_LABEL } from "@/lib/order-status";
import { AccountHeading, dateFormat, Skeleton, StatusPill } from "../../ui";

export const metadata = { title: "Order details" };

const ORDER_NUMBER = /^IK-\d{4}-\d{6}$/;

type Snapshot = { name?: string; line1?: string; line2?: string; city?: string; state?: string; pincode?: string; phone?: string };

async function Order({ params }: { params: PageProps<"/account/orders/[orderNumber]">["params"] }) {
  const { orderNumber } = await params;
  const user = await requireUser(`/account/orders/${encodeURIComponent(orderNumber)}`);
  if (!ORDER_NUMBER.test(orderNumber)) notFound();
  const order = await getOrderByNumber(user.id, orderNumber);
  if (!order) notFound();
  const address = (order.shipping_address ?? {}) as Snapshot;
  const history = [...order.order_status_history].sort((a, b) => a.created_at.localeCompare(b.created_at));

  return (
    <>
      <AccountHeading
        title={`Order ${order.order_number}`}
        intro={`Placed ${dateFormat.format(new Date(order.created_at))}`}
        action={<StatusPill status={order.status} />}
      />
      <div className="grid grid-cols-1 gap-12 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section aria-labelledby="items-heading">
          <div className="mb-8 max-w-xl">
            <OrderProgress status={order.status} />
          </div>
          <h2 id="items-heading" className="sr-only">Items</h2>
          <ul className="divide-y divide-line border-y border-line">
            {order.order_items.map((item) => (
              <li key={item.id} className="flex flex-wrap justify-between gap-4 py-4">
                <div>
                  {item.product_slug ? (
                    <Link href={`/products/${item.product_slug}`} className="font-medium underline-offset-4 hover:underline">{item.product_name}</Link>
                  ) : (
                    <span className="font-medium">{item.product_name}</span>
                  )}
                  <p className="text-sm text-ink-2">{item.colour} · {item.size} · Qty {item.quantity}</p>
                </div>
                <span>{formatINR(item.line_total_paise)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-6 space-y-2 text-sm">
            <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatINR(order.subtotal_paise)}</dd></div>
            {order.discount_paise > 0 ? (
              <div className="flex justify-between"><dt>Discount{order.coupon_code ? ` (${order.coupon_code})` : ""}</dt><dd>−{formatINR(order.discount_paise)}</dd></div>
            ) : null}
            <div className="flex justify-between"><dt>Shipping</dt><dd>{order.shipping_paise ? formatINR(order.shipping_paise) : "Free"}</dd></div>
            <div className="flex justify-between text-ink-2">
              <dt>GST{order.tax_inclusive ? " (included)" : ""}</dt>
              <dd>{formatINR(order.tax_paise)}</dd>
            </div>
            <div className="flex justify-between border-t border-line pt-3 text-base font-medium"><dt>Total</dt><dd>{formatINR(order.total_paise)}</dd></div>
          </dl>
        </section>

        <aside className="space-y-10 text-sm">
          <section>
            <h2 className="text-micro uppercase tracking-[0.12em]">Payment</h2>
            <p className="mt-3">{PAYMENT_STATUS_LABEL[order.payment_status]}</p>
          </section>
          <section>
            <h2 className="text-micro uppercase tracking-[0.12em]">Delivery address</h2>
            <address className="mt-3 not-italic text-ink-2">
              {[address.name, address.line1, address.line2, [address.city, address.state].filter(Boolean).join(", "), address.pincode, address.phone]
                .filter(Boolean)
                .map((line) => <span key={line} className="block">{line}</span>)}
            </address>
          </section>
          <section>
            <h2 className="text-micro uppercase tracking-[0.12em]">Shipment</h2>
            {order.shipments.length ? (
              <ul className="mt-3 space-y-4">
                {order.shipments.map((s) => (
                  <li key={s.id}>
                    {s.is_mock ? <SampleBadge label="Test / mock shipment" /> : null}
                    <p className="mt-1">{SHIPMENT_STATUS_LABEL[s.status]}</p>
                    {s.courier ? <p className="text-ink-2">{s.courier}{s.awb ? ` · AWB ${s.awb}` : ""}</p> : null}
                    {s.tracking_url && !s.is_mock ? (
                      <a href={s.tracking_url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Track with courier</a>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-ink-2">Not shipped yet.</p>
            )}
          </section>
          <section>
            <h2 className="text-micro uppercase tracking-[0.12em]">History</h2>
            <ol className="mt-3 space-y-2 border-l border-line pl-4">
              {history.map((h) => (
                <li key={`${h.to_status}-${h.created_at}`}>
                  {ORDER_STATUS_LABEL[h.to_status]} <span className="text-ink-2">· {dateFormat.format(new Date(h.created_at))}</span>
                </li>
              ))}
            </ol>
          </section>
          <p className="text-ink-2">
            Need help with this order? <Link href="/contact" className="text-ink underline underline-offset-4">Contact us</Link> and mention {order.order_number}.
          </p>
        </aside>
      </div>
    </>
  );
}

export default function OrderPage({ params }: PageProps<"/account/orders/[orderNumber]">) {
  return (
    <>
      <Link href="/account/orders" className="mb-6 inline-block text-sm underline underline-offset-4">← All orders</Link>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Order params={params} />
      </Suspense>
    </>
  );
}
