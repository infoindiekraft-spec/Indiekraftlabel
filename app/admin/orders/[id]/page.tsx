import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SampleBadge } from "@/components/ui/container";
import { getAdminOrder, OrderAdminError, refundCheck } from "@/database/admin/orders";
import { emailsForOrder } from "@/database/email";
import { getReturnWindowDays } from "@/database/settings";
import { AdminHeading, AdminSkeleton } from "@/features/admin/components/ui";
import { requireStaff } from "@/features/admin/guard";
import { CourierPanel } from "@/features/admin/orders/components/courier-panel";
import { OpenReturnForm, RefundPanel, ReturnItem, StatusControl, TrackingForm, type ReturnRow } from "@/features/admin/orders/components/order-controls";
import { manualNextStatuses, RETURNABLE, returnedQuantities, suggestedRefund, TRACKABLE, unrefundedReturns } from "@/features/admin/orders/format";
import { idSchema } from "@/features/admin/products/schemas";
import { roleAllows } from "@/features/admin/roles";
import { StatusPill } from "@/features/orders/status-pill";
import { formatINR } from "@/lib/money";
import { ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL, SHIPMENT_STATUS_LABEL } from "@/lib/order-status";
import { SHIPPABLE } from "@/features/shipping/fulfil";
import { getPaymentProvider } from "@/services/payments";
import { getEmailProvider } from "@/services/email";
import { getShipping } from "@/services/shipping";

export const metadata = { title: "Order" };

type Snapshot = { name?: string; line1?: string; line2?: string | null; city?: string; state?: string; pincode?: string; phone?: string };
const when = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const heading = "text-micro uppercase tracking-[0.12em]";
const REFUND_STATES = ["cancelled", "returned", "refund_initiated", "refunded"];

const EMAIL_LABEL: Record<string, string> = {
  order_confirmed: "Order confirmed",
  order_shipped: "Shipped",
  order_out_for_delivery: "Out for delivery",
  order_delivered: "Delivered",
};
const EMAIL_STATUS: Record<string, string> = {
  queued: "waiting to send",
  sending: "sending",
  failed: "not sent",
  skipped: "not sent",
};

async function Order({ params }: { params: PageProps<"/admin/orders/[id]">["params"] }) {
  const { id } = await params;
  const staff = await requireStaff(`/admin/orders/${id}`);
  if (!idSchema.safeParse(id).success) notFound();
  const order = await getAdminOrder(id);
  if (!order) notFound();
  const isAdmin = roleAllows(staff.roles, "admin");
  const address = (order.shipping_address ?? {}) as Snapshot;
  const history = [...order.order_status_history].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const itemLabel = new Map(order.order_items.map((i) => [i.id, `${i.product_name} · ${i.colour} · ${i.size}`]));
  const manual = order.shipments.find((s) => s.provider === "manual") ?? null;
  const mock = order.payments.some((p) => p.provider === "mock");
  const emails = await emailsForOrder(order.id).catch(() => null);
  const emailProvider = getEmailProvider();
  const live = order.shipments.find((s) => s.provider !== "manual" && s.status !== "cancelled") ?? null;
  const courier = live
    ? { ...live, events: [...live.shipment_events].sort((a, b) => b.occurred_at.localeCompare(a.occurred_at)) }
    : null;
  const shipping = getShipping();

  const taken = returnedQuantities(order.returns);
  const returnable = RETURNABLE.includes(order.status)
    ? order.order_items.map((i) => ({ id: i.id, label: itemLabel.get(i.id) ?? i.product_name, left: i.quantity - (taken.get(i.id) ?? 0) })).filter((i) => i.left > 0)
    : [];
  const returns: ReturnRow[] = [...order.returns]
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((r) => ({ ...r, label: itemLabel.get(r.order_item_id) ?? "Item", refunded: r.status === "refunded" }));

  let refund: { refundable: number; provider: string } | null = null;
  if (isAdmin && REFUND_STATES.includes(order.status)) {
    try {
      const check = await refundCheck(order.id);
      refund = { refundable: check.refundable_paise, provider: check.provider };
    } catch (e) {
      if (!(e instanceof OrderAdminError)) throw e;
    }
  }
  const returnWindow = RETURNABLE.includes(order.status) ? await getReturnWindowDays() : null;

  return (
    <>
      <AdminHeading
        title={order.order_number}
        intro={`Placed ${when.format(new Date(order.created_at))} · ${PAYMENT_STATUS_LABEL[order.payment_status]}`}
        action={<div className="flex items-center gap-2">{mock ? <SampleBadge label="Test / mock payment" /> : null}<StatusPill status={order.status} /></div>}
      />
      <div className="grid grid-cols-1 gap-12 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-12">
          <section aria-labelledby="order-items">
            <h2 id="order-items" className={heading}>Items</h2>
            <ul className="mt-3 divide-y divide-line border-y border-line">
              {order.order_items.map((item) => (
                <li key={item.id} className="flex flex-wrap justify-between gap-4 py-4 text-sm">
                  <div>
                    {item.product_id ? <Link href={`/admin/products/${item.product_id}`} className="font-medium underline-offset-4 hover:underline">{item.product_name}</Link> : <span className="font-medium">{item.product_name}</span>}
                    <p className="text-ink-2">{item.colour} · {item.size} · SKU {item.sku} · Qty {item.quantity} × {formatINR(item.unit_price_paise)}</p>
                  </div>
                  <span>{formatINR(item.line_total_paise)}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-6 max-w-md space-y-2 text-sm">
              <div className="flex justify-between"><dt>Subtotal</dt><dd>{formatINR(order.subtotal_paise)}</dd></div>
              {order.discount_paise > 0 ? <div className="flex justify-between"><dt>Discount{order.coupon_code ? ` (${order.coupon_code})` : ""}</dt><dd>−{formatINR(order.discount_paise)}</dd></div> : null}
              <div className="flex justify-between"><dt>Shipping</dt><dd>{order.shipping_paise ? formatINR(order.shipping_paise) : "Free"}</dd></div>
              {order.tax_paise > 0 ? <div className="flex justify-between text-ink-2"><dt>GST{order.tax_inclusive ? " (included)" : ""}</dt><dd>{formatINR(order.tax_paise)}</dd></div> : null}
              <div className="flex justify-between border-t border-line pt-3 text-base font-medium"><dt>Total</dt><dd>{formatINR(order.total_paise)}</dd></div>
            </dl>
          </section>

          <section aria-labelledby="order-returns" className="space-y-4">
            <h2 id="order-returns" className={heading}>Returns</h2>
            {returns.length ? (
              <ul className="divide-y divide-line border-y border-line">
                {returns.map((r) => <ReturnItem key={r.id} orderId={order.id} row={r} />)}
              </ul>
            ) : <p className="text-sm text-ink-2">No returns.</p>}
            {returnable.length ? (
              <>
                <p className="text-sm text-ink-2">
                  {returnWindow
                    ? `Customers can ask online within ${returnWindow} days of delivery.`
                    : "Online return requests are off until a return window is set, so customers contact you instead."}
                </p>
                <OpenReturnForm orderId={order.id} items={returnable} />
              </>
            ) : null}
          </section>

          {order.refunds.length ? (
            <section aria-labelledby="order-refunds">
              <h2 id="order-refunds" className={heading}>Refunds</h2>
              <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
                {order.refunds.map((r) => (
                  <li key={r.id} className="flex flex-wrap justify-between gap-2 py-3">
                    <div>
                      <p className="font-medium">{formatINR(r.amount_paise)} · {r.status === "processed" ? "Completed" : "Waiting for the provider"}</p>
                      <p className="text-ink-2">{r.provider_refund_id}{r.recorded_only ? " · recorded from the dashboard" : ""}{r.reason ? ` · ${r.reason}` : ""}</p>
                    </div>
                    <div className="text-right text-ink-2">
                      {r.is_mock ? <SampleBadge label="Test / mock" /> : null}
                      <p>{when.format(new Date(r.created_at))}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section aria-labelledby="order-history">
            <h2 id="order-history" className={heading}>History</h2>
            <ol className="mt-3 space-y-2 border-l border-line pl-4 text-sm">
              {history.map((h) => (
                <li key={h.id}>
                  {ORDER_STATUS_LABEL[h.to_status]} <span className="text-ink-2">· {when.format(new Date(h.created_at))}{h.changed_by ? "" : " · automatic"}</span>
                  {h.note ? <p className="text-ink-2">{h.note}</p> : null}
                </li>
              ))}
            </ol>
          </section>

          <section aria-labelledby="order-emails">
            <h2 id="order-emails" className={heading}>Emails to the customer</h2>
            {emails === null ? (
              <p className="mt-3 text-sm text-danger">Couldn&apos;t load the emails just now.</p>
            ) : emails.length ? (
              <ul className="mt-3 space-y-2 text-sm">
                {emails.map((e) => (
                  <li key={e.kind}>
                    {EMAIL_LABEL[e.kind] ?? e.kind}
                    <span className="text-ink-2">
                      {" · "}
                      {e.status === "sent" && e.sent_at ? `sent ${when.format(new Date(e.sent_at))}` : EMAIL_STATUS[e.status] ?? e.status}
                      {e.status !== "sent" && e.last_error ? ` (${e.last_error})` : ""}
                    </span>
                    {e.is_mock ? <>{" "}<SampleBadge label="TEST/MOCK" /></> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-ink-2">None yet. The customer is emailed when the order is confirmed, ships, is out for delivery and is delivered.</p>
            )}
            {!emailProvider ? <p className="mt-2 text-sm text-ink-2">No email service is connected, so emails wait in the queue (and are dropped after two days).</p> : null}
          </section>
        </div>

        <aside className="space-y-10 text-sm">
          {manualNextStatuses(order.status).length ? <StatusControl orderId={order.id} next={manualNextStatuses(order.status)} /> : null}
          {refund ? (
            <RefundPanel
              orderId={order.id}
              refundable={refund.refundable}
              suggested={suggestedRefund(order.status, order.returns, refund.refundable)}
              returns={unrefundedReturns(order.returns).map((r) => ({ id: r.id, label: `${itemLabel.get(r.order_item_id) ?? "Item"} × ${r.quantity}`, amount: r.refund_amount_paise }))}
              providerReady={getPaymentProvider()?.name === refund.provider}
              mock={refund.provider === "mock"}
            />
          ) : null}
          <section aria-labelledby="order-customer">
            <h2 id="order-customer" className={heading}>Customer</h2>
            <p className="mt-3">{order.email}{order.phone ? ` · ${order.phone}` : ""}</p>
            {order.user_id ? <Link href={`/admin/customers/${order.user_id}`} className="underline underline-offset-4">Customer account</Link> : <p className="text-ink-2">Checked out as a guest.</p>}
            <address className="mt-4 not-italic text-ink-2">
              {[address.name, address.line1, address.line2, [address.city, address.state].filter(Boolean).join(", "), address.pincode, address.phone]
                .filter(Boolean)
                .map((line) => <span key={line} className="block">{line}</span>)}
            </address>
          </section>
          <section aria-labelledby="order-payment">
            <h2 id="order-payment" className={heading}>Payment</h2>
            {order.payments.length ? (
              <ul className="mt-3 space-y-3">
                {order.payments.map((p) => (
                  <li key={p.id}>
                    <p>{p.provider === "mock" ? "Test / mock" : "Razorpay"} · {PAYMENT_STATUS_LABEL[p.status]} · {formatINR(p.amount_paise)}</p>
                    <p className="text-ink-2">{[p.method, p.provider_payment_id].filter(Boolean).join(" · ")}</p>
                    {p.error_description ? <p className="text-danger">{p.error_description}</p> : null}
                  </li>
                ))}
              </ul>
            ) : <p className="mt-3 text-ink-2">No payment attempt.</p>}
          </section>
          <CourierPanel
            orderId={order.id}
            shipment={courier}
            provider={shipping ? { name: shipping.provider.name, isMock: shipping.provider.isMock } : null}
            canBook={SHIPPABLE.includes(order.status) && !manual?.awb}
          />
          {manual ? (
            <p className="text-ink-2">
              Shipment: {SHIPMENT_STATUS_LABEL[manual.status]}
              {manual.shipped_at ? ` · shipped ${day.format(new Date(manual.shipped_at))}` : ""}
              {manual.delivered_at ? ` · delivered ${day.format(new Date(manual.delivered_at))}` : ""}
            </p>
          ) : null}
          {TRACKABLE.includes(order.status) && !courier ? <TrackingForm orderId={order.id} shipment={manual} /> : null}
        </aside>
      </div>
    </>
  );
}

export default function OrderPage({ params }: PageProps<"/admin/orders/[id]">) {
  return (
    <>
      <Link href="/admin/orders" className="mb-6 inline-block text-sm underline underline-offset-4">← All orders</Link>
      <Suspense fallback={<AdminSkeleton className="h-[40rem]" />}>
        <Order params={params} />
      </Suspense>
    </>
  );
}
