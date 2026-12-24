import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SampleBadge } from "@/components/ui/container";
import { getOrderByNumber } from "@/database/account";
import { getReturnWindowDays } from "@/database/settings";
import { ReturnRequestForm } from "@/features/account/components/return-request";
import { requireUser } from "@/features/auth/session";
import { OrderProgress } from "@/features/orders/order-progress";
import { formatINR } from "@/lib/money";
import { ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL, RETURN_STATUS_LABEL, SHIPMENT_STATUS_LABEL } from "@/lib/order-status";
import { deliveredAt, returnDeadline, returnedQuantities, returnWindowOpen } from "@/lib/returns";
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
  const itemLabel = new Map(order.order_items.map((i) => [i.id, `${i.product_name} · ${i.colour} · ${i.size}`]));
  const canReturn = order.status === "delivered" || order.status === "return_requested";
  const deadline = canReturn ? returnDeadline(deliveredAt(history), await getReturnWindowDays()) : null;
  const windowOpen = returnWindowOpen(deadline);
  const taken = returnedQuantities(order.returns);
  const returnable = order.order_items
    .map((i) => ({ id: i.id, label: itemLabel.get(i.id) ?? i.product_name, left: i.quantity - (taken.get(i.id) ?? 0) }))
    .filter((i) => i.left > 0);
  const returns = [...order.returns].sort((a, b) => a.created_at.localeCompare(b.created_at));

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
            {order.tax_paise > 0 ? (
              <div className="flex justify-between text-ink-2">
                <dt>GST{order.tax_inclusive ? " (included)" : ""}</dt>
                <dd>{formatINR(order.tax_paise)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between border-t border-line pt-3 text-base font-medium"><dt>Total</dt><dd>{formatINR(order.total_paise)}</dd></div>
          </dl>
          {returns.length ? (
            <section aria-labelledby="returns-heading" className="mt-10">
              <h2 id="returns-heading" className="text-micro uppercase tracking-[0.12em]">Returns</h2>
              <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
                {returns.map((r) => (
                  <li key={r.id} className="space-y-1 py-4">
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="font-medium">{itemLabel.get(r.order_item_id) ?? "Item"} · Qty {r.quantity}</span>
                      <span className="text-[11px] uppercase tracking-[0.12em]">{RETURN_STATUS_LABEL[r.status]}</span>
                    </div>
                    <p className="text-ink-2">Requested {dateFormat.format(new Date(r.created_at))}{r.reason ? ` · ${r.reason}` : ""}</p>
                    {r.notes ? <p className="whitespace-pre-line text-ink-2">{r.notes}</p> : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {order.refunds.length ? (
            <section aria-labelledby="refunds-heading" className="mt-10">
              <h2 id="refunds-heading" className="text-micro uppercase tracking-[0.12em]">Refunds</h2>
              <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
                {order.refunds.map((r) => (
                  <li key={r.id} className="flex flex-wrap justify-between gap-2 py-3">
                    <span>
                      {r.is_mock ? <><SampleBadge label="Test / mock refund" />{" "}</> : null}
                      {formatINR(r.amount_paise)}
                    </span>
                    <span className="text-ink-2">
                      {r.status === "processed" && r.processed_at ? `Refunded ${dateFormat.format(new Date(r.processed_at))}` : `Started ${dateFormat.format(new Date(r.created_at))} · on its way`}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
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
            {order.shipments.some((s) => s.status !== "cancelled") ? (
              <ul className="mt-3 space-y-4">
                {order.shipments.filter((s) => s.status !== "cancelled").map((s) => (
                  <li key={s.id}>
                    {s.is_mock ? <SampleBadge label="Test / mock shipment" /> : null}
                    <p className="mt-1">{SHIPMENT_STATUS_LABEL[s.status]}</p>
                    {s.courier ? <p className="text-ink-2">{s.courier}{s.awb ? ` · AWB ${s.awb}` : ""}</p> : null}
                    {s.tracking_url && !s.is_mock ? (
                      <a href={s.tracking_url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Track with courier</a>
                    ) : null}
                  </li>
                ))}
                <li>
                  <Link href={`/track/${order.order_number}`} className="underline underline-offset-4">Tracking details</Link>
                </li>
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
          {canReturn ? (
            <section aria-labelledby="return-heading">
              <h2 id="return-heading" className="text-micro uppercase tracking-[0.12em]">Return</h2>
              <div className="mt-3">
                {windowOpen && deadline && returnable.length ? (
                  <ReturnRequestForm orderId={order.id} orderNumber={order.order_number} items={returnable} deadline={dateFormat.format(deadline)} />
                ) : windowOpen ? (
                  <p className="text-ink-2">Every item on this order has a return request. We&apos;ll review it and update this page.</p>
                ) : deadline ? (
                  <p className="text-ink-2">The online return window closed on {dateFormat.format(deadline)}. <Link href="/contact" className="text-ink underline underline-offset-4">Contact us</Link> if you need help.</p>
                ) : (
                  <p className="text-ink-2">To return something from this order, <Link href="/contact" className="text-ink underline underline-offset-4">contact us</Link> with the order number. See the <Link href="/return-policy" className="text-ink underline underline-offset-4">return policy</Link>.</p>
                )}
              </div>
            </section>
          ) : null}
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
