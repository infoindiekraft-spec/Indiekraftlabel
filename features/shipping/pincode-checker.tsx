"use client";

import { Truck } from "lucide-react";
import { useActionState, useId } from "react";
import { checkPincode, type PincodeState } from "./pincode-actions";

export function PincodeChecker() {
  const [state, action, pending] = useActionState<PincodeState, FormData>(checkPincode, { status: "idle" });
  const id = useId();
  return (
    <form action={action} className="border border-line p-4" noValidate>
      <label htmlFor={id} className="flex items-center gap-2 text-micro uppercase tracking-[0.12em]">
        <Truck size={16} strokeWidth={1.5} aria-hidden /> Check delivery
      </label>
      <div className="mt-3 flex gap-2">
        <input
          id={id}
          name="pincode"
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={6}
          placeholder="PIN code"
          aria-invalid={state.status === "invalid"}
          aria-describedby={`${id}-msg`}
          className="h-10 min-w-0 flex-1 rounded-[2px] border border-line bg-transparent px-3 text-sm"
        />
        <button
          type="submit"
          disabled={pending}
          className="h-10 border border-ink px-4 text-micro uppercase tracking-[0.12em] hover:bg-ink hover:text-paper disabled:opacity-40"
        >
          Check
        </button>
      </div>
      <p id={`${id}-msg`} role="status" className={`mt-2 min-h-4 text-xs ${state.status === "invalid" ? "text-danger" : "text-ink-2"}`}>
        {state.status === "idle" ? "" : state.message}
      </p>
    </form>
  );
}
