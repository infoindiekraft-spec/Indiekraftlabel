"use client";

import { startTransition, useActionState, useEffect, useId, useRef, type FormEvent } from "react";
import { buttonClass } from "@/components/ui/button";
import { FormMessage } from "@/features/auth/components/form-parts";
import { replyToTicket, type ReplyState } from "./ticket-actions";

/** A customer's reply on their own ticket. */
export function TicketReply({ ticketId }: { ticketId: string }) {
  const [state, run, pending] = useActionState<ReplyState, FormData>(replyToTicket, { status: "idle" });
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === "sent") form.current?.reset();
  }, [state]);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => run(data));
  };
  return (
    <form ref={form} onSubmit={onSubmit} noValidate className="space-y-3">
      <input type="hidden" name="ticket_id" value={ticketId} />
      {state.status === "error" ? <FormMessage tone="error">{state.message}</FormMessage> : null}
      {state.status === "sent" ? <FormMessage tone="success">Reply sent.</FormMessage> : null}
      <label htmlFor={`${id}-body`} className="text-micro uppercase tracking-[0.12em]">Your reply</label>
      <textarea id={`${id}-body`} name="body" required maxLength={4500} rows={4} className="block w-full border border-line bg-paper px-4 py-3 text-base outline-none focus:border-ink" />
      <button type="submit" disabled={pending} aria-disabled={pending} className={buttonClass("primary")}>
        {pending ? "Sending…" : "Send reply"}
      </button>
    </form>
  );
}
