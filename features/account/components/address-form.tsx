"use client";

import { useActionState, useId } from "react";
import { Field, FormMessage, SubmitButton } from "@/features/auth/components/form-parts";
import type { Address } from "@/database/account";
import { INDIAN_STATES } from "@/lib/india";
import { saveAddress, type FormState } from "../actions";

const idle: FormState = { status: "idle" };

export function AddressForm({ address }: { address?: Address }) {
  const [state, action] = useActionState(saveAddress, idle);
  const err = (k: string) => (state.status === "error" ? state.fields?.[k] : undefined);
  const stateId = `${useId()}-state`;
  return (
    <form action={action} noValidate className="space-y-5">
      {address ? <input type="hidden" name="id" value={address.id} /> : null}
      {state.status === "error" && state.message ? <FormMessage tone="error">{state.message}</FormMessage> : null}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field label="Full name" name="name" autoComplete="name" required defaultValue={address?.name} error={err("name")} />
        <Field label="Mobile number" name="phone" type="tel" inputMode="tel" autoComplete="tel-national" required defaultValue={address?.phone.replace(/^\+91/, "")} error={err("phone")} />
      </div>
      <Field label="House number, building, street" name="line1" autoComplete="address-line1" required defaultValue={address?.line1} error={err("line1")} />
      <Field label="Area, locality (optional)" name="line2" autoComplete="address-line2" defaultValue={address?.line2 ?? ""} error={err("line2")} />
      <Field label="Landmark (optional)" name="landmark" defaultValue={address?.landmark ?? ""} error={err("landmark")} />
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <Field label="PIN code" name="pincode" inputMode="numeric" autoComplete="postal-code" maxLength={6} required defaultValue={address?.pincode} error={err("pincode")} />
        <Field label="City" name="city" autoComplete="address-level2" required defaultValue={address?.city} error={err("city")} />
        <div>
          <label htmlFor={stateId} className="text-micro uppercase tracking-[0.12em]">
            State
          </label>
          <select
            id={stateId}
            name="state"
            required
            autoComplete="address-level1"
            defaultValue={address?.state ?? ""}
            aria-invalid={err("state") ? true : undefined}
            aria-describedby={err("state") ? `${stateId}-error` : undefined}
            className="mt-2 block h-12 w-full border border-line bg-paper px-3 text-base outline-none focus:border-ink aria-invalid:border-danger"
          >
            <option value="" disabled>
              Choose
            </option>
            {INDIAN_STATES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          {err("state") ? (
            <p id={`${stateId}-error`} className="mt-1.5 text-xs text-danger">
              {err("state")}
            </p>
          ) : null}
        </div>
      </div>
      <label className="flex items-center gap-3 text-sm">
        <input type="checkbox" name="is_default" defaultChecked={address?.is_default ?? false} className="size-4 accent-ink" />
        Use as my default delivery address
      </label>
      <p className="text-xs text-ink-2">We deliver within India only.</p>
      <div className="max-w-xs">
        <SubmitButton>{address ? "Save changes" : "Save address"}</SubmitButton>
      </div>
    </form>
  );
}
