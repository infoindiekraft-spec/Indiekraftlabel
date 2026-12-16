import { Check } from "lucide-react";
import { SampleBadge } from "@/components/ui/container";
import { ORDER_STATUS_LABEL, SHIPMENT_STATUS_LABEL } from "@/lib/order-status";
import type { TrackingData } from "./tracking";

const when = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const dayLabel = (d: string) =>
  new Date(`${d}T12:00:00+05:30`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

const JOURNEY = ["Ordered", "Shipped", "Out for delivery", "Delivered"] as const;
function journeyStep(order: TrackingData["orderStatus"], shipment: TrackingData["shipments"][number] | undefined) {
  if (shipment?.status === "delivered" || order === "delivered") return 3;
  if (shipment?.status === "out_for_delivery" || order === "out_for_delivery") return 2;
  if (order === "shipped" || (shipment && ["picked_up", "in_transit", "failed_delivery"].includes(shipment.status))) return 1;
  return 0;
}

/** Tracking for one order: where the parcel is, when it should arrive, and every courier scan. */
export function TrackingView({ data }: { data: TrackingData }) {
  const [current] = data.shipments;
  const step = journeyStep(data.orderStatus, current);
  return (
    <div className="space-y-8">
      <div>
        <p className="text-micro uppercase tracking-[0.12em] text-ink-2">Order {data.orderNumber}</p>
        <p className="mt-2 font-display text-3xl">{current ? SHIPMENT_STATUS_LABEL[current.status] : ORDER_STATUS_LABEL[data.orderStatus]}</p>
        {current?.estimatedDelivery ? <p className="mt-2">Expected by <span className="font-medium">{dayLabel(current.estimatedDelivery)}</span></p> : null}
        {current?.deliveredAt ? <p className="mt-2">Delivered {when.format(new Date(current.deliveredAt))}</p> : null}
      </div>

      <ol className="grid grid-cols-4 gap-2" aria-label="Delivery progress">
        {JOURNEY.map((label, i) => (
          <li key={label} className="text-xs" aria-current={i === step ? "step" : undefined}>
            <span className={`block h-1 ${i <= step ? "bg-ink" : "bg-line"}`} />
            <span className={`mt-2 flex items-center gap-1 ${i <= step ? "text-ink" : "text-ink-2"}`}>
              {i < step ? <Check size={12} strokeWidth={2} aria-hidden /> : null}
              {label}
              <span className="sr-only">{i < step ? " (done)" : i === step ? " (current)" : ""}</span>
            </span>
          </li>
        ))}
      </ol>

      {data.shipments.length === 0 ? (
        <p className="text-ink-2">Your order hasn&apos;t been handed to a courier yet. Tracking appears here once it ships.</p>
      ) : (
        data.shipments.map((s, i) => (
          <section key={`${s.awb ?? "shipment"}-${i}`} aria-label="Shipment" className="space-y-4 border-t border-line pt-6">
            {s.isMock ? (
              <p className="flex flex-wrap items-center gap-2 text-sm text-ink-2">
                <SampleBadge label="TEST/MOCK shipment" /> Test tracking, not from a courier.
              </p>
            ) : null}
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-ink-2">Status</dt>
              <dd>{SHIPMENT_STATUS_LABEL[s.status]}</dd>
              {s.courier ? (<><dt className="text-ink-2">Courier</dt><dd>{s.courier}</dd></>) : null}
              {s.awb ? (<><dt className="text-ink-2">Tracking number</dt><dd className="break-all">{s.awb}</dd></>) : null}
            </dl>
            {s.trackingUrl ? (
              <a href={s.trackingUrl} target="_blank" rel="noopener noreferrer" className="inline-block text-sm underline underline-offset-4">
                Track with the courier
              </a>
            ) : null}
            {s.events.length ? (
              <ol className="space-y-4 border-l border-line pl-4" aria-label="Tracking updates">
                {s.events.map((e) => (
                  <li key={`${e.at}-${e.text}`} className="text-sm">
                    <p>{e.text}</p>
                    <p className="text-xs text-ink-2">
                      {when.format(new Date(e.at))}
                      {e.location ? ` · ${e.location}` : ""}
                    </p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-ink-2">No courier updates yet.</p>
            )}
          </section>
        ))
      )}
    </div>
  );
}
