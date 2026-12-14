"use client";

import { ArrowRight } from "lucide-react";
import { useActionState, useId } from "react";
import { type NewsletterState, subscribeToNewsletter } from "./actions";

export function NewsletterForm({ compact = false }: { compact?: boolean }) {
  const [state, action, pending] = useActionState<NewsletterState, FormData>(
    subscribeToNewsletter,
    { status: "idle" },
  );
  const id = useId();

  return (
    <form action={action} noValidate>
      <label htmlFor={id} className={compact ? "text-sm" : "text-micro uppercase tracking-[0.12em]"}>
        {compact ? "Newsletter: new collections and editorials." : "Email address"}
      </label>
      <div className="mt-3 flex border-b border-ink focus-within:border-clay">
        <input
          id={id}
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="you@example.com"
          aria-invalid={state.status === "invalid"}
          aria-describedby={`${id}-msg`}
          className="min-w-0 flex-1 bg-transparent py-3 text-base outline-none placeholder:text-ink-2/60"
        />
        <button
          type="submit"
          disabled={pending}
          className="flex items-center gap-2 py-3 pl-3 text-micro uppercase tracking-[0.12em] disabled:opacity-40"
        >
          Subscribe <ArrowRight size={16} strokeWidth={1.5} aria-hidden />
        </button>
      </div>
      <p
        id={`${id}-msg`}
        role="status"
        className={`mt-2 min-h-5 text-xs ${state.status === "invalid" ? "text-danger" : "text-ink-2"}`}
      >
        {state.status === "idle" ? "" : state.message}
      </p>
    </form>
  );
}
