"use client";

import { useActionState, useId, useState } from "react";
import { FormMessage, SubmitButton } from "@/features/auth/components/form-parts";
import { askForReturn, type FormState } from "../actions";

const idle: FormState = { status: "idle" };

export type ReturnableLine = { id: string; label: string; left: number };

/** Customers ask to return items of a delivered order, within the store's return window. */
export function ReturnRequestForm({ orderId, orderNumber, items, deadline }: { orderId: string; orderNumber: string; items: ReturnableLine[]; deadline: string }) {
  const [state, action] = useActionState(askForReturn, idle);
  const [open, setOpen] = useState(false);
  const id = useId();
  if (state.status === "saved") return <FormMessage tone="success">{state.message}</FormMessage>;
  if (!open) {
    return (
      <div className="space-y-2">
        <p className="text-ink-2">You can ask to return items until {deadline}.</p>
        <button type="button" onClick={() => setOpen(true)} className="text-ink underline underline-offset-4">Request a return</button>
      </div>
    );
  }
  const reasonError = state.status === "error" ? state.fields?.reason : undefined;
  return (
    <form action={action} noValidate className="space-y-4 border border-line p-4">
      <input type="hidden" name="order_id" value={orderId} />
      <input type="hidden" name="order_number" value={orderNumber} />
      {state.status === "error" && state.message ? <FormMessage tone="error">{state.message}</FormMessage> : null}
      <fieldset className="space-y-3">
        <legend className="text-micro uppercase tracking-[0.12em]">What would you like to return?</legend>
        {items.map((item) => (
          <div key={item.id} className="flex flex-wrap items-center gap-3">
            <label className="flex items-start gap-3">
              <input type="checkbox" name="item" value={item.id} className="mt-0.5 size-4 accent-ink" />
              <span>{item.label}</span>
            </label>
            {item.left > 1 ? (
              <label className="ml-auto flex items-center gap-2">
                Qty
                <select name={`qty_${item.id}`} defaultValue="1" className="h-9 border border-line bg-paper px-2">
                  {Array.from({ length: item.left }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
                </select>
              </label>
            ) : <input type="hidden" name={`qty_${item.id}`} value="1" />}
          </div>
        ))}
      </fieldset>
      <div>
        <label htmlFor={`${id}-reason`} className="text-micro uppercase tracking-[0.12em]">Why are you returning it?</label>
        <textarea id={`${id}-reason`} name="reason" required maxLength={1000} aria-invalid={reasonError ? true : undefined} aria-describedby={reasonError ? `${id}-reason-error` : undefined} className="mt-2 block min-h-24 w-full border border-line bg-paper px-3 py-2 text-base outline-none focus:border-ink aria-invalid:border-danger" />
        {reasonError ? <p id={`${id}-reason-error`} className="mt-1.5 text-xs text-danger">{reasonError}</p> : null}
      </div>
      <p className="text-ink-2">We review every request and update this page with what happens next.</p>
      <div className="flex flex-wrap items-center gap-4">
        <div className="w-full max-w-xs"><SubmitButton>Send return request</SubmitButton></div>
        <button type="button" onClick={() => setOpen(false)} className="underline underline-offset-4">Not now</button>
      </div>
    </form>
  );
}
