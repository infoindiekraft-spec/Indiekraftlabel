"use client";

import { useEffect, useRef } from "react";
import { TICKET_STATUSES, TICKET_STATUS_STAFF_LABEL, type TicketStatus } from "@/features/support/format";
import { fieldError, FormStatus, Select, Submit, TextArea, useAdminForm } from "../../components/form";
import { replyAsStaff, saveTicketStatus } from "../actions";

const heading = "text-micro uppercase tracking-[0.12em]";

export function StaffReplyForm({ ticketId, guestEmail, email }: { ticketId: string; guestEmail: string | null; email: "live" | "mock" | "off" }) {
  const { state, pending, onSubmit } = useAdminForm(replyAsStaff);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === "saved") form.current?.reset();
  }, [state]);
  return (
    <section aria-labelledby="ticket-reply" className="space-y-3">
      <h2 id="ticket-reply" className={heading}>Reply</h2>
      <p className="text-sm text-ink-2">
        {email === "live" ? (
          guestEmail ? "Your reply is emailed to the customer." : "Your reply is emailed to the customer and shown under Account › Support."
        ) : email === "mock" ? (
          "TEST/MOCK email: your reply goes to the local test inbox, not to the customer."
        ) : guestEmail ? (
          <>No email service is connected, and this customer has no account to read replies, so also send it from your inbox to <a href={`mailto:${guestEmail}`} className="underline underline-offset-4">{guestEmail}</a>.</>
        ) : (
          "No email service is connected, so the customer sees replies only under Account › Support."
        )}
      </p>
      <form ref={form} onSubmit={onSubmit} noValidate className="space-y-3">
        <input type="hidden" name="ticket_id" value={ticketId} />
        <FormStatus state={state} />
        <TextArea label="Message to the customer" name="body" required maxLength={5000} error={fieldError(state, "body")} />
        <Select label="Then set the status to" name="status" defaultValue="pending_customer" className="max-w-xs">
          {(["pending_customer", "in_progress", "resolved"] as TicketStatus[]).map((s) => <option key={s} value={s}>{TICKET_STATUS_STAFF_LABEL[s]}</option>)}
        </Select>
        <Submit pending={pending} pendingLabel="Sending…">Add reply</Submit>
      </form>
    </section>
  );
}

export function TicketStatusForm({ ticketId, status, notes }: { ticketId: string; status: TicketStatus; notes: string | null }) {
  const { state, pending, onSubmit } = useAdminForm(saveTicketStatus);
  return (
    <section aria-labelledby="ticket-status" className="space-y-3">
      <h2 id="ticket-status" className={heading}>Status</h2>
      <form onSubmit={onSubmit} noValidate className="space-y-3">
        <input type="hidden" name="ticket_id" value={ticketId} />
        <FormStatus state={state} />
        <Select label="Set status" name="status" defaultValue={status}>
          {TICKET_STATUSES.map((s) => <option key={s} value={s}>{TICKET_STATUS_STAFF_LABEL[s]}</option>)}
        </Select>
        <TextArea label="Internal notes" name="resolution_notes" maxLength={2000} defaultValue={notes ?? ""} hint="Only staff see these." error={fieldError(state, "resolution_notes")} className="[&_textarea]:min-h-24" />
        <Submit pending={pending} variant="secondary">Save status</Submit>
      </form>
    </section>
  );
}
