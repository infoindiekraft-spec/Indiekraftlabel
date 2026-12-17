"use client";

import { useState } from "react";
import { SHIPMENT_STATUS_LABEL, type ShipmentStatus } from "@/lib/order-status";
import { FormStatus, Submit, useAdminForm } from "../../components/form";
import { bookCourier, cancelCourierShipment, refreshShipment } from "../shipping-actions";

const heading = "text-micro uppercase tracking-[0.12em]";

export type CourierShipmentView = {
  id: string;
  provider: string;
  status: ShipmentStatus;
  courier: string | null;
  awb: string | null;
  provider_shipment_id: string | null;
  tracking_url: string | null;
  estimated_delivery: string | null;
  pickup_date: string | null;
  attention: string | null;
  is_mock: boolean;
  last_synced_at: string | null;
  events: { status: string; description: string | null; location: string | null; occurred_at: string }[];
};

const dateOnly = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const dateTime = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const day = (d: string) => dateOnly.format(new Date(`${d}T12:00:00+05:30`));

/**
 * Courier booking for an order: book (create, AWB, pickup), carry on after a failed step,
 * refresh tracking, or cancel before pickup.
 */
export function CourierPanel({
  orderId,
  shipment,
  provider,
  canBook,
}: {
  orderId: string;
  shipment: CourierShipmentView | null;
  /** The connected provider, or null when none is. */
  provider: { name: string; isMock: boolean } | null;
  canBook: boolean;
}) {
  const book = useAdminForm(bookCourier);
  const refresh = useAdminForm(refreshShipment);
  const cancel = useAdminForm(cancelCourierShipment);
  const [confirming, setConfirming] = useState(false);
  // Only the latest action's message is shown.
  const [last, setLast] = useState<"book" | "refresh" | "cancel" | null>(null);
  const submit = (which: "book" | "refresh" | "cancel", handler: (e: React.FormEvent<HTMLFormElement>) => void) => (e: React.FormEvent<HTMLFormElement>) => {
    setLast(which);
    handler(e);
  };

  const providerLabel = (name: string, mock: boolean) => (mock ? "TEST/MOCK courier" : name === "shiprocket" ? "Shiprocket" : name);
  const unfinished = shipment && (!shipment.awb || shipment.status === "pending" || shipment.status === "created");
  const cancellable = shipment && ["pending", "created", "pickup_scheduled"].includes(shipment.status);

  if (!shipment && (!provider || !canBook)) return null;
  return (
    <section aria-labelledby="order-courier" className="space-y-3">
      <h2 id="order-courier" className={heading}>Courier</h2>
      {last === "book" ? <FormStatus state={book.state} /> : null}
      {last === "refresh" ? <FormStatus state={refresh.state} /> : null}
      {last === "cancel" ? <FormStatus state={cancel.state} /> : null}

      {shipment ? (
        <div className="space-y-2">
          {shipment.is_mock ? (
            <p className="inline-block border border-olive px-1.5 py-0.5 text-[10px] uppercase tracking-[0.12em] text-olive">TEST/MOCK shipment · no courier booked</p>
          ) : null}
          <p className="font-medium">{SHIPMENT_STATUS_LABEL[shipment.status]}</p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-ink-2">
            <dt>Provider</dt>
            <dd>{providerLabel(shipment.provider, shipment.is_mock)}</dd>
            {shipment.courier ? (<><dt>Courier</dt><dd>{shipment.courier}</dd></>) : null}
            {shipment.awb ? (<><dt>AWB</dt><dd className="break-all">{shipment.awb}</dd></>) : null}
            {shipment.pickup_date ? (<><dt>Pickup</dt><dd>{day(shipment.pickup_date)}</dd></>) : null}
            {shipment.estimated_delivery ? (<><dt>Expected</dt><dd>{day(shipment.estimated_delivery)}</dd></>) : null}
            {shipment.last_synced_at ? (<><dt>Updated</dt><dd>{dateTime.format(new Date(shipment.last_synced_at))}</dd></>) : null}
          </dl>
          {shipment.tracking_url && !shipment.is_mock ? (
            <a href={shipment.tracking_url} target="_blank" rel="noopener noreferrer" className="inline-block underline underline-offset-4">Courier tracking page</a>
          ) : null}
          {shipment.attention ? <p className="text-danger" role="note">{shipment.attention}</p> : null}
          {shipment.events.length ? (
            <ol className="mt-2 space-y-1.5 border-l border-line pl-3 text-xs">
              {shipment.events.slice(0, 6).map((e) => (
                <li key={`${e.occurred_at}-${e.status}`}>
                  <span className="text-ink-2">{dateTime.format(new Date(e.occurred_at))}</span> · {e.description ?? e.status}
                  {e.location ? <span className="text-ink-2"> · {e.location}</span> : null}
                </li>
              ))}
            </ol>
          ) : null}
        </div>
      ) : (
        <p className="text-ink-2">
          Books {provider?.isMock ? "a TEST/MOCK courier (nothing is really booked)" : "Shiprocket's recommended courier"}, gets the AWB and requests pickup. The order moves to shipped when the courier picks it up.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {!shipment || unfinished ? (
          <form onSubmit={submit("book", book.onSubmit)}>
            <input type="hidden" name="order_id" value={orderId} />
            <Submit pending={book.pending} pendingLabel="Booking…" variant={shipment ? "secondary" : "primary"}>
              {shipment ? "Continue booking" : provider?.isMock ? "Book TEST/MOCK courier" : "Book courier"}
            </Submit>
          </form>
        ) : null}
        {shipment?.awb && shipment.status !== "cancelled" ? (
          <form onSubmit={submit("refresh", refresh.onSubmit)}>
            <input type="hidden" name="shipment_id" value={shipment.id} />
            <Submit pending={refresh.pending} pendingLabel="Refreshing…" variant="secondary">Refresh tracking</Submit>
          </form>
        ) : null}
      </div>

      {shipment && cancellable ? (
        confirming ? (
          <form onSubmit={submit("cancel", cancel.onSubmit)} className="space-y-2">
            <input type="hidden" name="shipment_id" value={shipment.id} />
            <p className="text-ink-2">Cancel this shipment{shipment.awb ? " with the courier" : ""}? The order itself stays as it is.</p>
            <div className="flex flex-wrap items-center gap-3">
              <Submit pending={cancel.pending} pendingLabel="Cancelling…" className="bg-danger hover:bg-danger/85">Cancel shipment</Submit>
              <button type="button" onClick={() => setConfirming(false)} className="text-sm underline underline-offset-4">Keep it</button>
            </div>
          </form>
        ) : (
          <button type="button" onClick={() => setConfirming(true)} className="block text-sm text-danger underline underline-offset-4">Cancel shipment…</button>
        )
      ) : null}
    </section>
  );
}
