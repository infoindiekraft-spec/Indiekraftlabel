import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getTicket, type AdminTicket } from "@/database/admin/support";
import { AdminHeading, AdminSkeleton } from "@/features/admin/components/ui";
import { requireStaff } from "@/features/admin/guard";
import { idSchema } from "@/features/admin/products/schemas";
import { StaffReplyForm, TicketStatusForm } from "@/features/admin/support/components/ticket-controls";
import { StatusPill } from "@/features/orders/status-pill";
import { CATEGORY_LABEL, TICKET_STATUS_STAFF_LABEL, type TicketCategory } from "@/features/support/format";
import { TicketThread } from "@/features/support/ticket-thread";
import { getEmailProvider } from "@/services/email";

export const metadata = { title: "Support request" };

const when = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const heading = "text-micro uppercase tracking-[0.12em]";
const VIA = { form: "the contact form", assistant: "the Help chat", admin: "staff" } as Record<string, string>;
const TOOL = {
  list_my_orders: "Listed the customer's orders",
  verify_order: "Checked an order number with the customer's email or phone",
  get_order_status: "Looked up an order",
  check_return_eligibility: "Checked return eligibility",
  get_policy: "Read a policy page",
  get_contact_options: "Showed contact options",
  create_support_ticket: "Opened this request",
} as Record<string, string>;

function HelpChat({ chat }: { chat: AdminTicket["chat"] }) {
  return (
    <section aria-labelledby="ticket-chat" className="space-y-3">
      <h2 id="ticket-chat" className={heading}>Help chat before this request</h2>
      <p className="text-sm text-ink-2">What the customer and the Help assistant said. Tool lookups are listed by name only; their results are not stored.</p>
      {chat.length ? (
        <ol className="space-y-2 border-l border-line pl-4 text-sm">
          {chat.map((m) =>
            m.role === "tool" ? (
              <li key={m.id} className="text-xs text-ink-2">{TOOL[m.tool_name ?? ""] ?? m.tool_name} · {m.content === "ok" ? "done" : "failed"}</li>
            ) : (
              <li key={m.id}>
                <span className="font-medium">{m.role === "user" ? "Customer" : "Help"}:</span>{" "}
                <span className="whitespace-pre-wrap [overflow-wrap:anywhere]">{m.content}</span>
              </li>
            ),
          )}
        </ol>
      ) : <p className="text-sm text-ink-2">The chat has since been deleted.</p>}
    </section>
  );
}

async function Ticket({ params }: { params: PageProps<"/admin/support/[id]">["params"] }) {
  const { id } = await params;
  await requireStaff(`/admin/support/${id}`);
  if (!idSchema.safeParse(id).success) notFound();
  const t = await getTicket(id);
  if (!t) notFound();
  return (
    <>
      <p className="mb-6 text-sm"><Link href="/admin/support" className="underline underline-offset-4">← Support</Link></p>
      <AdminHeading
        title={t.subject || CATEGORY_LABEL[t.category as TicketCategory]}
        intro={`${t.ticket_number} · ${CATEGORY_LABEL[t.category as TicketCategory]} · from ${VIA[t.created_via] ?? t.created_via}, ${when.format(new Date(t.created_at))}`}
        action={<span className="border border-line px-3 py-1 text-sm">{TICKET_STATUS_STAFF_LABEL[t.status]}</span>}
      />
      <div className="grid grid-cols-1 gap-12 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-12">
          <section aria-labelledby="ticket-thread" className="space-y-3">
            <h2 id="ticket-thread" className={heading}>Messages</h2>
            <TicketThread messages={t.support_messages} audience="staff" />
          </section>
          {t.status === "closed" ? (
            <p className="text-sm text-ink-2">This request is closed. Reopen it under Status to reply.</p>
          ) : (
            <StaffReplyForm ticketId={t.id} guestEmail={t.user_id ? null : t.email} email={emailMode()} />
          )}
          {t.conversation_id || t.created_via === "assistant" ? <HelpChat chat={t.chat} /> : null}
        </div>
        <aside className="space-y-10 text-sm">
          <section aria-labelledby="ticket-customer" className="space-y-2">
            <h2 id="ticket-customer" className={heading}>Customer</h2>
            <p><a href={`mailto:${t.email}`} className="underline underline-offset-4 [overflow-wrap:anywhere]">{t.email}</a></p>
            {t.user_id ? <p><Link href={`/admin/customers/${t.user_id}`} className="underline underline-offset-4">Customer account</Link></p> : <p className="text-ink-2">Guest (no account)</p>}
          </section>
          <section aria-labelledby="ticket-order" className="space-y-2">
            <h2 id="ticket-order" className={heading}>Order</h2>
            {t.orders ? (
              <p className="flex items-center gap-3">
                <Link href={`/admin/orders/${t.orders.id}`} className="font-medium underline underline-offset-4">{t.orders.order_number}</Link>
                <StatusPill status={t.orders.status} />
              </p>
            ) : <p className="text-ink-2">None linked. An order is linked only when it matched the customer&apos;s account or email.</p>}
          </section>
          <TicketStatusForm ticketId={t.id} status={t.status} notes={t.resolution_notes} />
        </aside>
      </div>
    </>
  );
}

export default function TicketPage({ params }: PageProps<"/admin/support/[id]">) {
  return (
    <Suspense fallback={<AdminSkeleton className="h-[40rem]" />}>
      <Ticket params={params} />
    </Suspense>
  );
}

function emailMode(): "live" | "mock" | "off" {
  const provider = getEmailProvider();
  return provider ? (provider.isMock ? "mock" : "live") : "off";
}
