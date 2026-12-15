"use client";

import Link from "next/link";
import { startTransition, useActionState, useId, type FormEvent } from "react";
import { buttonClass } from "@/components/ui/button";
import { Field, FormMessage } from "@/features/auth/components/form-parts";
import { TICKET_CATEGORIES } from "./format";
import { submitTicket, type TicketFormState } from "./ticket-actions";

const labelClass = "text-micro uppercase tracking-[0.12em]";
const control = "mt-2 block w-full border border-line bg-paper px-4 text-base outline-none transition-colors focus:border-ink aria-invalid:border-danger";

/** Contact form: opens a support ticket. Signed-in customers reply to it from their account. */
export function TicketForm({ email }: { email: string | null }) {
  const [state, run, pending] = useActionState<TicketFormState, FormData>(submitTicket, { status: "idle" });
  const id = useId();
  const err = (k: string) => (state.status === "error" ? state.fields?.[k] : undefined);
  // Submitting from onSubmit keeps what was typed when something needs fixing.
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => run(data));
  };

  if (state.status === "sent") {
    return (
      <div role="status" className="border border-line p-6">
        <p className="font-medium">Thanks. Your request {state.ticketNumber} is with our team.</p>
        <p className="mt-2 text-ink-2">
          {state.signedIn ? (
            <>
              We&apos;ll reply by email, and you can follow it under{" "}
              <Link href={`/account/support/${state.ticketNumber}`} className="text-ink underline underline-offset-4">
                Account › Support
              </Link>
              .
            </>
          ) : (
            "We'll reply by email. Keep the request number in case you contact us again."
          )}
        </p>
      </div>
    );
  }

  const fieldError = (k: string) => (err(k) ? <p id={`${id}-${k}-error`} className="mt-1.5 text-xs text-danger">{err(k)}</p> : null);
  return (
    <form onSubmit={onSubmit} noValidate aria-labelledby={`${id}-title`} className="space-y-5">
      <h2 id={`${id}-title`} className="font-display text-2xl">Send us a message</h2>
      {state.status === "error" && state.message ? <FormMessage tone="error">{state.message}</FormMessage> : null}
      {email ? (
        <p className="text-sm text-ink-2">We&apos;ll reply to {email}, the email on your account.</p>
      ) : (
        <Field label="Email" name="email" type="email" autoComplete="email" required maxLength={254} error={err("email")} />
      )}
      <div>
        <label htmlFor={`${id}-category`} className={labelClass}>What is it about?</label>
        <select id={`${id}-category`} name="category" required defaultValue="" aria-invalid={err("category") ? true : undefined} aria-describedby={err("category") ? `${id}-category-error` : undefined} className={`${control} h-12`}>
          <option value="" disabled>Choose one</option>
          {TICKET_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        {fieldError("category")}
      </div>
      <Field label="Order number (optional)" name="order_number" placeholder="IK-2026-000123" maxLength={20} spellCheck={false} autoCapitalize="characters" error={err("order_number")} hint="From your order confirmation." />
      <Field label="Subject" name="subject" required maxLength={200} error={err("subject")} />
      <div>
        <label htmlFor={`${id}-message`} className={labelClass}>Message</label>
        <textarea id={`${id}-message`} name="message" required maxLength={4500} rows={6} aria-invalid={err("message") ? true : undefined} aria-describedby={`${id}-message-hint${err("message") ? ` ${id}-message-error` : ""}`} className={`${control} py-3`} />
        <p id={`${id}-message-hint`} className="mt-1.5 text-xs text-ink-2">Never send passwords, card numbers, OTPs or UPI PINs.</p>
        {fieldError("message")}
      </div>
      {/* Left empty by people; bots fill it. */}
      <div aria-hidden className="hidden">
        <label htmlFor={`${id}-website`}>Website</label>
        <input id={`${id}-website`} name="website" tabIndex={-1} autoComplete="off" />
      </div>
      <button type="submit" disabled={pending} aria-disabled={pending} className={buttonClass("primary", "w-full sm:w-auto")}>
        {pending ? "Sending…" : "Send message"}
      </button>
    </form>
  );
}
