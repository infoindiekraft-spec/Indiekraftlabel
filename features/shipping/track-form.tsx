"use client";

import { useActionState, useId, useState } from "react";
import { FormMessage } from "@/features/auth/components/form-parts";
import { lookupTracking, type TrackState } from "./track-actions";
import { TrackingView } from "./tracking-view";

export function TrackForm() {
  // A new key starts a fresh lookup ("Track another order").
  const [round, setRound] = useState(0);
  return <Lookup key={round} onReset={() => setRound((r) => r + 1)} />;
}

function Lookup({ onReset }: { onReset: () => void }) {
  const [state, action, pending] = useActionState<TrackState, FormData>(lookupTracking, { status: "idle" });
  const id = useId();
  // Controlled, so a failed lookup keeps what was typed (form actions reset uncontrolled fields).
  const [values, setValues] = useState({ order: "", contact: "" });
  const field = (k: string) => (state.status === "error" ? state.fields?.[k] : undefined);
  if (state.status === "found") {
    return (
      <div className="space-y-8">
        <TrackingView data={state.data} />
        <button type="button" onClick={onReset} className="text-sm underline underline-offset-4">Track another order</button>
      </div>
    );
  }
  return (
    <form action={action} noValidate className="max-w-md space-y-5" aria-describedby={`${id}-status`}>
      <div id={`${id}-status`}>{state.status === "error" ? <FormMessage tone="error">{state.message}</FormMessage> : null}</div>
      {(["order", "contact"] as const).map((name) => (
        <div key={name}>
          <label htmlFor={`${id}-${name}`} className="text-micro uppercase tracking-[0.12em]">
            {name === "order" ? "Order number" : "Email or mobile number"}
          </label>
          <input
            id={`${id}-${name}`}
            name={name}
            required
            value={values[name]}
            onChange={(e) => setValues((v) => ({ ...v, [name]: e.target.value }))}
            maxLength={name === "order" ? 20 : 200}
            autoComplete={name === "order" ? "off" : "email"}
            placeholder={name === "order" ? "IK-2026-000123" : undefined}
            spellCheck={false}
            aria-invalid={field(name) ? true : undefined}
            aria-describedby={field(name) ? `${id}-${name}-err` : undefined}
            className="mt-2 h-12 w-full rounded-[2px] border border-line bg-transparent px-3 text-base"
          />
          {field(name) ? <p id={`${id}-${name}-err`} className="mt-1 text-xs text-danger">{field(name)}</p> : null}
        </div>
      ))}
      <button type="submit" disabled={pending} className="flex h-12 w-full items-center justify-center bg-olive text-micro uppercase tracking-[0.12em] text-paper hover:bg-ink disabled:opacity-40">
        {pending ? "Looking up…" : "Track order"}
      </button>
    </form>
  );
}
