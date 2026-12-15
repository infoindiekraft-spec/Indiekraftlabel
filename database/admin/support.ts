import "server-only";
import type { TicketStatus } from "@/features/support/format";
import { getServerSupabase } from "@/lib/supabase/server";

/*
 * Support tickets for staff, read and written as the signed-in staff member (RLS: staff
 * manage tickets and messages, and read Help conversations). Replies go through
 * ticket_staff_reply so the message and the status change happen together.
 */

export const TICKET_PAGE_SIZE = 25;

export const TICKET_VIEWS = {
  open: { label: "Open", statuses: ["open", "in_progress"] },
  waiting: { label: "Waiting on customer", statuses: ["pending_customer"] },
  done: { label: "Resolved and closed", statuses: ["resolved", "closed"] },
  all: { label: "All", statuses: null },
} as const satisfies Record<string, { label: string; statuses: readonly TicketStatus[] | null }>;
export type TicketView = keyof typeof TICKET_VIEWS;

async function client() {
  const db = await getServerSupabase();
  if (!db) throw new Error("Supabase is not configured");
  return db;
}
function fail(context: string, error: { message: string; code?: string }): never {
  throw new Error(`admin support ${context}: ${error.code ?? ""} ${error.message}`.trim());
}

export async function listTickets({ q, view, page }: { q: string; view: TicketView; page: number }) {
  const db = await client();
  let query = db
    .from("support_tickets")
    .select("id, ticket_number, email, subject, category, status, created_via, created_at, last_message_at, last_author, orders (order_number)", { count: "exact" })
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .range((page - 1) * TICKET_PAGE_SIZE, page * TICKET_PAGE_SIZE - 1);
  const statuses = TICKET_VIEWS[view].statuses;
  if (statuses) query = query.in("status", statuses);
  const term = q.replace(/[%_,()\\.:"']/g, " ").trim();
  if (term) query = query.or(`ticket_number.ilike.%${term}%,email.ilike.%${term}%,subject.ilike.%${term}%`);
  const { data, error, count } = await query;
  if (error) fail("list", error);
  return { tickets: data, total: count ?? 0 };
}

export async function countOpenTickets(): Promise<number> {
  const db = await client();
  const { count, error } = await db.from("support_tickets").select("id", { count: "exact", head: true }).in("status", ["open", "in_progress"]);
  if (error) fail("count", error);
  return count ?? 0;
}

export async function getTicket(id: string) {
  const db = await client();
  const { data, error } = await db
    .from("support_tickets")
    .select(
      `id, ticket_number, user_id, email, subject, category, description, status, resolution_notes, created_via, created_at, updated_at, conversation_id,
       orders (id, order_number, status), support_messages (id, author, body, created_at)`,
    )
    .eq("id", id)
    .maybeSingle();
  if (error) fail("get", error);
  if (!data) return null;
  let chat: { id: string; role: string; content: string; tool_name: string | null; created_at: string }[] = [];
  if (data.conversation_id) {
    const r = await db.from("ai_messages").select("id, role, content, tool_name, created_at").eq("conversation_id", data.conversation_id).order("created_at").limit(200);
    if (r.error) fail("chat", r.error);
    chat = r.data;
  }
  return { ...data, support_messages: [...data.support_messages].sort((a, b) => a.created_at.localeCompare(b.created_at)), chat };
}
export type AdminTicket = NonNullable<Awaited<ReturnType<typeof getTicket>>>;

export type StaffReplyResult = "ok" | "not_found" | "bad_body";

export async function staffReply(ticketId: string, body: string, status: TicketStatus): Promise<StaffReplyResult> {
  const db = await client();
  const { data, error } = await db.rpc("ticket_staff_reply", { p_ticket_id: ticketId, p_body: body, p_status: status });
  if (error) fail("reply", error);
  return data as StaffReplyResult;
}

/** Sets status and notes; returns the previous status, or null if the ticket is gone. */
export async function updateTicket(ticketId: string, status: TicketStatus, notes: string | null): Promise<TicketStatus | null> {
  const db = await client();
  const before = await db.from("support_tickets").select("status").eq("id", ticketId).maybeSingle();
  if (before.error) fail("before", before.error);
  if (!before.data) return null;
  const { error } = await db.from("support_tickets").update({ status, resolution_notes: notes }).eq("id", ticketId);
  if (error) fail("update", error);
  return before.data.status;
}
