"use client";

import { useState } from "react";
import { formatINR } from "@/lib/money";
import { RETURN_STATUS_LABEL, type OrderStatus, type ReturnStatus } from "@/lib/order-status";
import { Checkbox, fieldError, FormStatus, Submit, TextArea, TextInput, useAdminForm } from "../../components/form";
import { parseRupees, rupeesText } from "../../products/format";
import { decideReturnAction, moveOrder, openReturnForCustomer, recordDashboardRefund, refundOrder, saveTracking } from "../actions";
import { MANUAL_STEP_LABEL } from "../format";

const heading = "text-micro uppercase tracking-[0.12em]";

/** The next fulfilment step, with an optional note; cancelling asks for a reason first. */
export function StatusControl({ orderId, next }: { orderId: string; next: OrderStatus[] }) {
  const { state, pending, onSubmit } = useAdminForm(moveOrder);
  const [cancelling, setCancelling] = useState(false);
  const forward = next.filter((s) => s !== "cancelled");
  const canCancel = next.includes("cancelled");
  return (
    <section aria-labelledby="order-step" className="space-y-3">
      <h2 id="order-step" className={heading}>Next step</h2>
      <FormStatus state={state} />
      {cancelling ? (
        <form onSubmit={onSubmit} noValidate className="space-y-3">
          <input type="hidden" name="order_id" value={orderId} />
          <input type="hidden" name="status" value="cancelled" />
          <TextArea label="Reason for cancelling" name="note" required maxLength={500} error={fieldError(state, "note")} hint="Kept in the order history. The order's stock goes back on sale. Refund a paid order afterwards." className="[&_textarea]:min-h-20" />
          <div className="flex flex-wrap items-center gap-3">
            <Submit pending={pending} pendingLabel="Cancelling…" className="bg-danger hover:bg-danger/85">Cancel order</Submit>
            <button type="button" onClick={() => setCancelling(false)} className="text-sm underline underline-offset-4">Keep the order</button>
          </div>
        </form>
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-3">
          <input type="hidden" name="order_id" value={orderId} />
          {forward.length ? (
            <>
              <TextInput label="Note (optional)" name="note" maxLength={500} hint="Kept in the order history." />
              <div className="flex flex-wrap gap-2">
                {forward.map((s, i) => (
                  <Submit key={s} pending={pending} name="status" value={s} variant={i === 0 ? "primary" : "secondary"}>{MANUAL_STEP_LABEL[s] ?? s}</Submit>
                ))}
              </div>
            </>
          ) : null}
          {canCancel ? (
            <button type="button" onClick={() => setCancelling(true)} className="block text-sm text-danger underline underline-offset-4">Cancel order…</button>
          ) : null}
        </form>
      )}
    </section>
  );
}

export type TrackingValues = { courier: string | null; awb: string | null; tracking_url: string | null; estimated_delivery: string | null };

export function TrackingForm({ orderId, shipment }: { orderId: string; shipment: TrackingValues | null }) {
  const { state, pending, onSubmit } = useAdminForm(saveTracking);
  const err = (k: string) => fieldError(state, k);
  return (
    <section aria-labelledby="order-tracking" className="space-y-3">
      <h2 id="order-tracking" className={heading}>Tracking</h2>
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <input type="hidden" name="order_id" value={orderId} />
        <FormStatus state={state} />
        <TextInput label="Courier" name="courier" required maxLength={60} defaultValue={shipment?.courier ?? ""} error={err("courier")} />
        <TextInput label="Tracking (AWB) number" name="awb" required maxLength={40} defaultValue={shipment?.awb ?? ""} spellCheck={false} error={err("awb")} />
        <TextInput label="Tracking link" name="tracking_url" type="url" maxLength={500} defaultValue={shipment?.tracking_url ?? ""} error={err("tracking_url")} hint="Optional. The courier's https:// page for this parcel." />
        <TextInput label="Expected delivery" name="estimated_delivery" type="date" defaultValue={shipment?.estimated_delivery ?? ""} error={err("estimated_delivery")} hint="Optional." />
        <Submit pending={pending} variant="secondary">{shipment ? "Save tracking" : "Add tracking"}</Submit>
      </form>
    </section>
  );
}

export type ReturnableItem = { id: string; label: string; left: number };

/** Staff open a return for a customer (for example after a call or an email). */
export function OpenReturnForm({ orderId, items }: { orderId: string; items: ReturnableItem[] }) {
  const { state, pending, onSubmit } = useAdminForm(openReturnForCustomer);
  const [open, setOpen] = useState(false);
  if (!items.length) return null;
  if (!open) {
    return <button type="button" onClick={() => setOpen(true)} className="text-sm underline underline-offset-4">Open a return for the customer…</button>;
  }
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4 border border-line p-4">
      <input type="hidden" name="order_id" value={orderId} />
      <FormStatus state={state} />
      <fieldset className="space-y-3">
        <legend className={heading}>Items to return</legend>
        {items.map((item) => (
          <div key={item.id} className="flex flex-wrap items-center gap-3">
            <Checkbox label={item.label} name="item" value={item.id} />
            {item.left > 1 ? (
              <label className="ml-auto flex items-center gap-2 text-sm">
                Qty
                <select name={`qty_${item.id}`} defaultValue="1" className="h-9 border border-line bg-paper px-2">
                  {Array.from({ length: item.left }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
                </select>
              </label>
            ) : <input type="hidden" name={`qty_${item.id}`} value="1" />}
          </div>
        ))}
      </fieldset>
      <TextArea label="Reason" name="reason" required maxLength={1000} error={fieldError(state, "reason")} hint="What the customer told you. They can see it on their order." className="[&_textarea]:min-h-20" />
      <div className="flex flex-wrap items-center gap-3">
        <Submit pending={pending} pendingLabel="Opening…">Open return</Submit>
        <button type="button" onClick={() => setOpen(false)} className="text-sm underline underline-offset-4">Close</button>
      </div>
    </form>
  );
}

export type ReturnRow = {
  id: string;
  label: string;
  quantity: number;
  reason: string | null;
  notes: string | null;
  status: ReturnStatus;
  refund_amount_paise: number | null;
  restocked: boolean;
  refunded: boolean;
};

/** One return, with the decisions open to it. */
export function ReturnItem({ orderId, row }: { orderId: string; row: ReturnRow }) {
  const { state, pending, onSubmit } = useAdminForm(decideReturnAction);
  const choices: { value: string; label: string; danger?: boolean }[] =
    row.status === "requested"
      ? [{ value: "approved", label: "Approve" }, { value: "rejected", label: "Don't approve" }, { value: "cancelled", label: "Cancel return", danger: true }]
      : row.status === "approved"
        ? [{ value: "received", label: "Mark received" }, { value: "cancelled", label: "Cancel return", danger: true }]
        : [];
  return (
    <li className="space-y-3 py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-medium">{row.label} · Qty {row.quantity}</p>
        <span className="text-[11px] uppercase tracking-[0.12em]">{row.refunded ? "Refunded" : RETURN_STATUS_LABEL[row.status]}</span>
      </div>
      {row.reason ? <p className="text-sm text-ink-2">Reason: {row.reason}</p> : null}
      {row.notes ? <p className="whitespace-pre-line text-sm text-ink-2">Notes: {row.notes}</p> : null}
      <p className="text-sm text-ink-2">
        {row.refund_amount_paise != null ? `Suggested refund ${formatINR(row.refund_amount_paise)}` : null}
        {row.status === "received" ? (row.restocked ? " · Back in stock" : " · Not put back in stock") : null}
      </p>
      {choices.length ? (
        <form onSubmit={onSubmit} noValidate className="space-y-3">
          <input type="hidden" name="order_id" value={orderId} />
          <input type="hidden" name="return_id" value={row.id} />
          <FormStatus state={state} />
          <TextInput label="Note" name="note" maxLength={500} error={fieldError(state, "note")} hint="Required when not approving; the customer sees notes." />
          {row.status === "approved" ? <Checkbox label="Put back in stock when received" name="restock" defaultChecked hint="Untick if the item can't be sold again." /> : null}
          <div className="flex flex-wrap gap-2">
            {choices.map((c, i) => (
              <Submit key={c.value} pending={pending} name="decision" value={c.value} variant={i === 0 ? "primary" : "secondary"} className={c.danger ? "text-danger" : ""}>{c.label}</Submit>
            ))}
          </div>
        </form>
      ) : <FormStatus state={state} />}
    </li>
  );
}

export type RefundReturn = { id: string; label: string; amount: number | null };

/** Admins refund through the payment provider, or record one made in the Razorpay Dashboard. */
export function RefundPanel({
  orderId,
  refundable,
  suggested,
  returns,
  providerReady,
  mock,
}: {
  orderId: string;
  refundable: number;
  suggested: number;
  returns: RefundReturn[];
  providerReady: boolean;
  mock: boolean;
}) {
  const refund = useAdminForm(refundOrder);
  const record = useAdminForm(recordDashboardRefund);
  const [amount, setAmount] = useState(suggested ? rupeesText(suggested) : "");
  const [confirming, setConfirming] = useState(false);
  const paise = parseRupees(amount);
  const valid = paise != null && !Number.isNaN(paise) && paise >= 100 && paise <= refundable;

  const returnBoxes = returns.length ? (
    <fieldset className="space-y-2">
      <legend className={heading}>Returns this refund covers</legend>
      {returns.map((r) => (
        <Checkbox key={r.id} label={`${r.label}${r.amount != null ? ` (suggested ${formatINR(r.amount)})` : ""}`} name="return_id" value={r.id} defaultChecked />
      ))}
    </fieldset>
  ) : null;

  return (
    <section aria-labelledby="order-refund" className="space-y-4">
      <h2 id="order-refund" className={heading}>Refund</h2>
      {refundable > 0 ? <p className="text-sm">Left to refund: <strong>{formatINR(refundable)}</strong></p> : null}
      {refundable <= 0 ? (
        <>
          <FormStatus state={refund.state} />
          <FormStatus state={record.state} />
          <p className="text-sm text-ink-2">Fully refunded.</p>
        </>
      ) : providerReady ? (
        <form
          onSubmit={(e) => {
            if (!confirming && valid) {
              e.preventDefault();
              setConfirming(true);
              return;
            }
            setConfirming(false);
            refund.onSubmit(e);
          }}
          noValidate
          className="space-y-4"
        >
          <input type="hidden" name="order_id" value={orderId} />
          <FormStatus state={refund.state} />
          <TextInput
            label="Amount (₹)"
            name="amount"
            inputMode="decimal"
            required
            value={amount}
            onChange={(e) => { setAmount(e.target.value); setConfirming(false); }}
            error={fieldError(refund.state, "amount") ?? (amount && !valid ? `Enter an amount from ₹1 to ${formatINR(refundable)}.` : undefined)}
          />
          <TextInput label="Reason" name="reason" required maxLength={500} defaultValue={returns.length ? "Returned items" : "Order cancelled"} error={fieldError(refund.state, "reason")} />
          {returnBoxes}
          {confirming && paise ? (
            <div role="alert" className="space-y-3 border border-danger p-3 text-sm">
              <p>Refund {formatINR(paise)} to the customer{mock ? " (TEST/MOCK, no money moves)" : " through Razorpay"}? This can&apos;t be undone.</p>
              <div className="flex flex-wrap items-center gap-3">
                <Submit pending={refund.pending} pendingLabel="Refunding…">Yes, refund {formatINR(paise)}</Submit>
                <button type="button" onClick={() => setConfirming(false)} className="underline underline-offset-4">Go back</button>
              </div>
            </div>
          ) : (
            <Submit pending={refund.pending} pendingLabel="Refunding…">{mock ? "Refund (test/mock)" : "Refund through Razorpay"}</Submit>
          )}
        </form>
      ) : (
        <p className="text-sm text-ink-2">The payment provider for this order isn&apos;t connected here. Refund it in the Razorpay Dashboard, then record it below.</p>
      )}
      {refundable > 0 ? (
      <details className="border-t border-line pt-4" open={!providerReady}>
        <summary className="cursor-pointer text-sm underline underline-offset-4">Record a refund made in the Razorpay Dashboard</summary>
        <form onSubmit={record.onSubmit} noValidate className="mt-4 space-y-4">
          <input type="hidden" name="order_id" value={orderId} />
          <FormStatus state={record.state} />
          <TextInput label="Razorpay refund id" name="refund_id" required maxLength={40} spellCheck={false} placeholder="rfnd_…" error={fieldError(record.state, "refund_id")} />
          <TextInput label="Amount (₹)" name="amount" inputMode="decimal" required error={fieldError(record.state, "amount")} />
          <TextInput label="Reason" name="reason" maxLength={500} />
          {returnBoxes}
          <Submit pending={record.pending} variant="secondary">Record refund</Submit>
        </form>
      </details>
      ) : null}
    </section>
  );
}
