"use client";

import { useActionState } from "react";
import { FormMessage, SubmitButton } from "@/features/auth/components/form-parts";
import type { Address } from "@/database/account";
import { saveAddress, type FormState } from "../actions";
import { AddressFields } from "./address-fields";

const idle: FormState = { status: "idle" };

export function AddressForm({ address }: { address?: Address }) {
  const [state, action] = useActionState(saveAddress, idle);
  const err = (k: string) => (state.status === "error" ? state.fields?.[k] : undefined);
  return (
    <form action={action} noValidate className="space-y-5">
      {address ? <input type="hidden" name="id" value={address.id} /> : null}
      {state.status === "error" && state.message ? <FormMessage tone="error">{state.message}</FormMessage> : null}
      <AddressFields address={address} err={err} />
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
