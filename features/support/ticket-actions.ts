"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createTicket, customerReply, ownedOrderId, verifyOrderContact } from "@/database/support";
import { getCurrentUser } from "@/features/auth/session";
import { isSupabaseConfigured } from "@/lib/env.public";
import { allow, clientKey } from "@/lib/rate-limit";
import { TICKET_CATEGORIES, type TicketCategory } from "./format";
import { sendQueuedEmailsSoon } from "@/features/email/outbox";

/*
 * Support requests from the contact page, and customers' replies on their own tickets.
 * A ticket links an order only when the signed-in customer owns it, or when the order number
 * matches the email given; an unmatched number is kept as text for staff and never confirmed.
 */

export type TicketFormState =
  | { status: "idle" }
  | { status: "error"; message?: string; fields?: Record<string, string> }
  | { status: "sent"; ticketNumber: string; signedIn: boolean };

const categories = TICKET_CATEGORIES.map((c) => c.value) as [TicketCategory, ...TicketCategory[]];
const schema = z.object({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email({ error: "Enter a valid email address." })),
  category: z.enum(categories, { error: "Choose what it's about." }),
  order_number: z
    .string()
    .trim()
    .toUpperCase()
    .refine((s) => s === "" || /^IK-\d{4}-\d{6}$/.test(s), "Order numbers look like IK-2026-000123."),
  subject: z.string().trim().min(3, "Add a short subject.").max(200, "Keep the subject under 200 characters."),
  message: z.string().trim().min(10, "Tell us a little more (at least 10 characters).").max(4500, "Keep it under 4,500 characters."),
});

const str = (form: FormData, key: string) => {
  const v = form.get(key);
  return typeof v === "string" ? v : "";
};
const UNAVAILABLE = "Sorry, we couldn't send this right now. Nothing was saved. Please try again in a moment, or use the email or WhatsApp above.";

export async function submitTicket(_prev: TicketFormState, form: FormData): Promise<TicketFormState> {
  if (!isSupabaseConfigured()) return { status: "error", message: UNAVAILABLE };
  // Bots fill every field; people never see this one.
  if (str(form, "website")) return { status: "error", message: UNAVAILABLE };
  const user = await getCurrentUser();
  const parsed = schema.safeParse({
    email: user?.email ?? str(form, "email"),
    category: str(form, "category"),
    order_number: str(form, "order_number"),
    subject: str(form, "subject"),
    message: str(form, "message"),
  });
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) fields[String(issue.path[0])] ??= issue.message;
    return { status: "error", message: "Check the highlighted fields.", fields };
  }
  const input = parsed.data;
  try {
    const key = user ? `user:${user.id}` : await clientKey();
    if (!(await allow("ticket-form", key, 5, 3600))) {
      return { status: "error", message: "You've sent several requests in the last hour. Please wait a little, or reply on an existing request." };
    }
    let orderId: string | null = null;
    if (input.order_number) {
      orderId = user ? await ownedOrderId(user.id, input.order_number) : null;
      orderId ??= await verifyOrderContact(input.order_number, input.email);
    }
    const note = input.order_number && !orderId ? `Order number given (not matched to this ${user ? "account" : "email"}): ${input.order_number}\n\n` : "";
    const created = await createTicket({
      userId: user?.id ?? null,
      orderId,
      email: input.email,
      category: input.category,
      subject: input.subject,
      description: `${note}${input.message}`,
      createdVia: "form",
    });
    if (user) revalidatePath("/account/support");
    sendQueuedEmailsSoon();
    return { status: "sent", ticketNumber: created.ticketNumber, signedIn: !!user };
  } catch (e) {
    console.error("[support] ticket form failed", e);
    return { status: "error", message: UNAVAILABLE };
  }
}

export type ReplyState = { status: "idle" } | { status: "error"; message: string } | { status: "sent" };

const REPLY_MESSAGES: Record<"not_found" | "closed" | "bad_body", string> = {
  not_found: "This request isn't available. Reload the page.",
  closed: "This request is closed. Please open a new one from the contact page.",
  bad_body: "Write a reply of up to 4,500 characters.",
};

export async function replyToTicket(_prev: ReplyState, form: FormData): Promise<ReplyState> {
  const user = await getCurrentUser();
  if (!user) return { status: "error", message: "Sign in again to reply." };
  const ticketId = z.uuid().safeParse(str(form, "ticket_id"));
  const body = str(form, "body").trim();
  if (!ticketId.success) return { status: "error", message: REPLY_MESSAGES.not_found };
  if (body.length < 1 || body.length > 4500) return { status: "error", message: REPLY_MESSAGES.bad_body };
  try {
    if (!(await allow("ticket-reply", `user:${user.id}`, 20, 3600))) {
      return { status: "error", message: "You've sent many replies in the last hour. Please wait a little." };
    }
    const result = await customerReply(ticketId.data, user.id, body);
    if (result !== "ok") return { status: "error", message: REPLY_MESSAGES[result] };
  } catch (e) {
    console.error("[support] reply failed", e);
    return { status: "error", message: "Your reply wasn't sent. Please try again." };
  }
  revalidatePath("/account/support", "layout");
  return { status: "sent" };
}
