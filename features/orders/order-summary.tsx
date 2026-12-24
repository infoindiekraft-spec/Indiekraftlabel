import { formatINR } from "@/lib/money";
import type { OrderView } from "@/database/orders";

type Snapshot = { name?: string; line1?: string; line2?: string | null; city?: string; state?: string; pincode?: string; phone?: string };

/** Items, amounts and delivery address of an order (server component). */
export function OrderSummary({ order }: { order: OrderView }) {
  const a = (order.shipping_address ?? {}) as Snapshot;
  return (
    <div className="grid grid-cols-1 gap-10 md:grid-cols-[minmax(0,1fr)_260px]">
      <section aria-label="Items and amounts">
        <ul className="divide-y divide-line border-y border-line">
          {order.order_items.map((item) => (
            <li key={item.id} className="flex justify-between gap-4 py-4 text-sm">
              <span>
                <span className="font-medium">{item.product_name}</span>
                <span className="block text-ink-2">
                  {item.colour} · {item.size} · Qty {item.quantity}
                </span>
              </span>
              <span>{formatINR(item.line_total_paise)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-6 space-y-2 text-sm">
          <div className="flex justify-between">
            <dt>Subtotal</dt>
            <dd>{formatINR(order.subtotal_paise)}</dd>
          </div>
          {order.discount_paise > 0 ? (
            <div className="flex justify-between">
              <dt>Discount{order.coupon_code ? ` (${order.coupon_code})` : ""}</dt>
              <dd>−{formatINR(order.discount_paise)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between">
            <dt>Shipping</dt>
            <dd>{formatINR(order.shipping_paise)}</dd>
          </div>
          {order.tax_paise > 0 ? (
            <div className="flex justify-between text-ink-2">
              <dt>GST{order.tax_inclusive ? " (included)" : ""}</dt>
              <dd>{formatINR(order.tax_paise)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between border-t border-line pt-3 text-base font-medium">
            <dt>Total</dt>
            <dd data-order-total>{formatINR(order.total_paise)}</dd>
          </div>
        </dl>
      </section>
      <section aria-labelledby="order-address" className="text-sm">
        <h2 id="order-address" className="text-micro uppercase tracking-[0.12em]">
          Delivery address
        </h2>
        <address className="mt-3 not-italic text-ink-2">
          {[a.name, a.line1, a.line2, [a.city, a.state].filter(Boolean).join(", "), a.pincode, a.phone]
            .filter(Boolean)
            .map((line) => (
              <span key={line} className="block">
                {line}
              </span>
            ))}
        </address>
      </section>
    </div>
  );
}
