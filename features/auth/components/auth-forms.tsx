"use client";

import Link from "next/link";
import { useActionState } from "react";
import {
  type AuthFormState,
  requestPasswordReset,
  resendVerification,
  signIn,
  signUp,
  updatePassword,
} from "../actions";
import { Field, FormMessage, SubmitButton } from "./form-parts";

const idle: AuthFormState = { status: "idle" };

function errorOf(state: AuthFormState, key: string) {
  return state.status === "error" ? state.fields?.[key] : undefined;
}

export function LoginForm({ next }: { next: string }) {
  const [state, action] = useActionState(signIn, idle);
  const email = state.status !== "idle" ? state.email : undefined;
  return (
    <div className="space-y-6">
      <form action={action} noValidate className="space-y-5">
        <input type="hidden" name="next" value={next} />
        {state.status === "error" && state.message ? <FormMessage tone="error">{state.message}</FormMessage> : null}
        <Field key={`email-${email ?? ""}`} label="Email" name="email" type="email" autoComplete="email" required defaultValue={email} error={errorOf(state, "email")} />
        <Field label="Password" name="password" type="password" autoComplete="current-password" required error={errorOf(state, "password")} />
        <div className="flex justify-end">
          <Link href="/forgot-password" className="text-sm underline underline-offset-4">
            Forgot password?
          </Link>
        </div>
        <SubmitButton>Sign in</SubmitButton>
      </form>
      {state.status === "error" && state.unverified && email ? <ResendVerificationForm email={email} /> : null}
    </div>
  );
}

export function SignupForm() {
  const [state, action] = useActionState(signUp, idle);
  if (state.status === "sent") {
    return (
      <div className="space-y-6">
        <FormMessage tone="success">{state.message}</FormMessage>
        <p className="text-sm text-ink-2">
          Sent to <span className="text-ink">{state.email}</span>. The link expires in one hour.
        </p>
        <ResendVerificationForm email={state.email} />
      </div>
    );
  }
  const email = state.status === "error" ? state.email : undefined;
  return (
    <form action={action} noValidate className="space-y-5">
      {state.status === "error" && state.message ? <FormMessage tone="error">{state.message}</FormMessage> : null}
      <Field label="Full name (optional)" name="fullName" autoComplete="name" maxLength={120} error={errorOf(state, "fullName")} />
      <Field key={`email-${email ?? ""}`} label="Email" name="email" type="email" autoComplete="email" required defaultValue={email} error={errorOf(state, "email")} />
      <Field label="Password" name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} hint="At least 8 characters." error={errorOf(state, "password")} />
      <SubmitButton>Create account</SubmitButton>
    </form>
  );
}

export function ResendVerificationForm({ email }: { email: string }) {
  const [state, action] = useActionState(resendVerification, idle);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="email" value={email} />
      {state.status === "sent" ? <FormMessage tone="success">{state.message}</FormMessage> : null}
      {state.status === "error" && state.message ? <FormMessage tone="error">{state.message}</FormMessage> : null}
      <SubmitButton variant="secondary">Resend confirmation email</SubmitButton>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, action] = useActionState(requestPasswordReset, idle);
  if (state.status === "sent") return <FormMessage tone="success">{state.message}</FormMessage>;
  const email = state.status === "error" ? state.email : undefined;
  return (
    <form action={action} noValidate className="space-y-5">
      {state.status === "error" && state.message ? <FormMessage tone="error">{state.message}</FormMessage> : null}
      <Field key={`email-${email ?? ""}`} label="Email" name="email" type="email" autoComplete="email" required defaultValue={email} error={errorOf(state, "email")} />
      <SubmitButton>Send reset link</SubmitButton>
    </form>
  );
}

export function ResetPasswordForm() {
  const [state, action] = useActionState(updatePassword, idle);
  return (
    <form action={action} noValidate className="space-y-5">
      {state.status === "error" && state.message ? (
        <FormMessage tone="error">
          {state.message}{" "}
          <Link href="/forgot-password" className="underline underline-offset-4">
            Request a new link
          </Link>
        </FormMessage>
      ) : null}
      <Field label="New password" name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} hint="At least 8 characters." error={errorOf(state, "password")} />
      <Field label="Confirm new password" name="confirm" type="password" autoComplete="new-password" required error={errorOf(state, "confirm")} />
      <SubmitButton>Update password</SubmitButton>
    </form>
  );
}
