"use client";

import { useActionState } from "react";
import { Field, FormMessage, SubmitButton } from "@/features/auth/components/form-parts";
import type { Profile } from "@/database/account";
import { changePassword, saveProfile, type FormState } from "../actions";

const idle: FormState = { status: "idle" };
const err = (s: FormState, k: string) => (s.status === "error" ? s.fields?.[k] : undefined);

function Status({ state }: { state: FormState }) {
  if (state.status === "saved") return <FormMessage tone="success">{state.message}</FormMessage>;
  if (state.status === "error" && state.message) return <FormMessage tone="error">{state.message}</FormMessage>;
  return null;
}

export function ProfileForm({ profile, email }: { profile: Profile | null; email: string | null }) {
  const [state, action] = useActionState(saveProfile, idle);
  return (
    <form action={action} noValidate className="space-y-5">
      <Status state={state} />
      <div>
        <p className="text-micro uppercase tracking-[0.12em]">Email</p>
        <p className="mt-2 text-ink-2">{email ?? "—"}</p>
      </div>
      <Field label="Full name" name="full_name" autoComplete="name" maxLength={120} defaultValue={profile?.full_name ?? ""} error={err(state, "full_name")} />
      <Field label="Mobile number" name="phone" type="tel" inputMode="tel" autoComplete="tel-national" defaultValue={profile?.phone?.replace(/^\+91/, "") ?? ""} hint="10-digit Indian mobile number, used for delivery updates." error={err(state, "phone")} />
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="marketing_opt_in" defaultChecked={profile?.marketing_opt_in ?? false} className="mt-0.5 size-4 accent-ink" />
        <span>Email me about new collections and offers. You can unsubscribe at any time.</span>
      </label>
      <div className="max-w-xs">
        <SubmitButton>Save profile</SubmitButton>
      </div>
    </form>
  );
}

export function ChangePasswordForm() {
  const [state, action] = useActionState(changePassword, idle);
  return (
    <form action={action} noValidate className="space-y-5">
      <Status state={state} />
      <Field label="New password" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={72} hint="At least 8 characters." error={err(state, "password")} />
      <Field label="Confirm new password" name="confirm" type="password" autoComplete="new-password" error={err(state, "confirm")} />
      <div className="max-w-xs">
        <SubmitButton variant="secondary">Change password</SubmitButton>
      </div>
    </form>
  );
}
