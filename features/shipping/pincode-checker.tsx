"use client";

import { Check, Truck, X } from "lucide-react";
import { useActionState, useEffect, useId, useState } from "react";
import { checkPincode, type PincodeState } from "./pincode-actions";

const STORAGE_KEY = "ik_pincode";

/** PIN check on the product page. Remembers the last PIN code checked on this device. */
export function PincodeChecker({ price }: { price: number | null }) {
  const [state, action, pending] = useActionState<PincodeState, FormData>(checkPincode, { status: "idle" });
  const [pincode, setPincode] = useState("");
  const id = useId();

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reads browser storage once after hydration
      if (saved && /^[1-9][0-9]{5}$/.test(saved)) setPincode(saved);
    } catch {
      // Storage can be blocked; the field just starts empty.
    }
  }, []);

  useEffect(() => {
    if (state.status !== "serviceable" && state.status !== "unserviceable") return;
    try {
      window.localStorage.setItem(STORAGE_KEY, state.pincode);
    } catch {
      // Not remembered; nothing else depends on it.
    }
  }, [state]);

  const tone = state.status === "invalid" || state.status === "unserviceable" ? "text-danger" : state.status === "serviceable" ? "text-ink" : "text-ink-2";
  return (
    <form action={action} className="border border-line p-4" noValidate>
      <label htmlFor={id} className="flex items-center gap-2 text-micro uppercase tracking-[0.12em]">
        <Truck size={16} strokeWidth={1.5} aria-hidden /> Check delivery
      </label>
      <input type="hidden" name="value" value={price ?? 0} />
      <div className="mt-3 flex gap-2">
        <input
          id={id}
          name="pincode"
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={6}
          placeholder="PIN code"
          value={pincode}
          onChange={(e) => setPincode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          aria-invalid={state.status === "invalid"}
          aria-describedby={`${id}-msg`}
          className="h-10 min-w-0 flex-1 rounded-[2px] border border-line bg-transparent px-3 text-sm"
        />
        <button
          type="submit"
          disabled={pending}
          className="h-10 border border-ink px-4 text-micro uppercase tracking-[0.12em] hover:bg-ink hover:text-paper disabled:opacity-40"
        >
          {pending ? "Checking…" : "Check"}
        </button>
      </div>
      <div id={`${id}-msg`} role="status" className={`mt-2 min-h-4 text-xs ${tone}`}>
        {state.status === "idle" ? null : (
          <p className="flex items-start gap-1.5">
            {state.status === "serviceable" ? <Check size={14} strokeWidth={1.75} className="mt-px shrink-0 text-success" aria-hidden /> : null}
            {state.status === "unserviceable" ? <X size={14} strokeWidth={1.75} className="mt-px shrink-0" aria-hidden /> : null}
            <span>{state.message}</span>
          </p>
        )}
        {state.status === "serviceable" && state.shipping ? <p className="mt-1 text-ink-2">{state.shipping}</p> : null}
        {state.status === "serviceable" && state.isMock ? (
          <p className="mt-1">
            <span className="inline-block border border-olive px-1.5 py-0.5 text-[10px] uppercase tracking-[0.12em] text-olive">TEST/MOCK</span>{" "}
            <span className="text-ink-2">Test estimate, not from a courier.</span>
          </p>
        ) : null}
      </div>
    </form>
  );
}
