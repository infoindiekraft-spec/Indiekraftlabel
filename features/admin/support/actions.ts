"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { logAdminAction } from "@/database/admin/audit";
import { staffReply, updateTicket } from "@/database/admin/support";
import { TICKET_STATUSES, type TicketStatus } from "@/features/support/format";
import { AdminForbiddenError, assertRole } from "../guard";
import type { AdminFormState } from "../products/actions";
import { sendQueuedEmailsSoon } from "@/features/email/outbox";

const GENERIC = "That didn't save. Please try again.";
const FORBIDDEN = "Your account can't do this. Sign in again or ask an admin.";
const GONE = "This request no longer exists. Reload the page.";

const text = (form: FormData, key: string) => {
  const v = form.get(key);
  return typeof v === "string" ? v.trim() : "";
};
const status = z.enum(TICKET_STATUSES as [TicketStatus, ...TicketStatus[]]);

function refused(e: unknown, context: string): AdminFormState {
  if (e instanceof AdminForbiddenError) return { status: "error", message: FORBIDDEN };
  console.error(`[admin support] ${context}`, e);
  return { status: "error", message: GENERIC };
}
function changed(id: string) {
  revalidatePath(`/admin/support/${id}`);
  revalidatePath("/admin/support");
  revalidatePath("/account/support", "layout");
}

/** Adds the team's reply to the thread and sets the status (usually: waiting on the customer). */
export async function replyAsStaff(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const id = z.uuid().safeParse(text(form, "ticket_id"));
  const body = text(form, "body");
  const next = status.safeParse(text(form, "status") || "pending_customer");
  if (!id.success || !next.success) return { status: "error", message: GENERIC };
  if (body.length < 1 || body.length > 5000) return { status: "error", message: "Write a reply of up to 5,000 characters.", fields: { body: "Write a reply of up to 5,000 characters." } };
  try {
    await assertRole("staff");
    const result = await staffReply(id.data, body, next.data);
    if (result === "not_found") return { status: "error", message: GONE };
    if (result === "bad_body") return { status: "error", message: "Write a reply of up to 5,000 characters." };
  } catch (e) {
    return refused(e, "reply");
  }
  changed(id.data);
  sendQueuedEmailsSoon();
  return { status: "saved", message: "Reply added to the request." };
}

/** Status and internal resolution notes. Recorded in the audit log. */
export async function saveTicketStatus(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const id = z.uuid().safeParse(text(form, "ticket_id"));
  const next = status.safeParse(text(form, "status"));
  const notes = text(form, "resolution_notes");
  if (!id.success || !next.success) return { status: "error", message: GENERIC };
  if (notes.length > 2000) return { status: "error", message: "Keep notes under 2,000 characters.", fields: { resolution_notes: "Keep notes under 2,000 characters." } };
  try {
    await assertRole("staff");
    const before = await updateTicket(id.data, next.data, notes || null);
    if (before === null) return { status: "error", message: GONE };
    if (before !== next.data) await logAdminAction("ticket.status", "support_ticket", id.data, { from: before, to: next.data });
  } catch (e) {
    return refused(e, "status");
  }
  changed(id.data);
  return { status: "saved", message: "Saved." };
}
