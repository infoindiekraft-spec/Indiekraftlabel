import Link from "next/link";
import { Suspense } from "react";
import { listTickets } from "@/database/account";
import { requireUser } from "@/features/auth/session";
import { CATEGORY_LABEL, TICKET_STATUS_LABEL, type TicketCategory } from "@/features/support/format";
import { AccountHeading, dateFormat, EmptyState, Skeleton } from "../ui";

export const metadata = { title: "Support" };

async function Tickets() {
  const user = await requireUser("/account/support");
  const tickets = await listTickets(user.id);
  if (!tickets.length) {
    return (
      <EmptyState>
        You have no support requests. Need help? <Link href="/contact" className="text-ink underline underline-offset-4">Contact us</Link>.
      </EmptyState>
    );
  }
  return (
    <ul aria-label="Support requests" className="divide-y divide-line border-y border-line">
      {tickets.map((t) => (
        <li key={t.id} className="grid grid-cols-1 gap-1 py-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
          <div className="min-w-0">
            <Link href={`/account/support/${t.ticket_number}`} className="font-medium underline-offset-4 hover:underline [overflow-wrap:anywhere]">
              {t.subject || CATEGORY_LABEL[t.category as TicketCategory]}
            </Link>
            <p className="text-sm text-ink-2">
              {t.ticket_number} · {dateFormat.format(new Date(t.last_message_at ?? t.created_at))}
              {t.orders ? ` · Order ${t.orders.order_number}` : ""}
            </p>
          </div>
          <p className={`text-sm ${t.status === "pending_customer" ? "font-medium text-ink" : "text-ink-2"}`}>
            {t.status === "pending_customer" || t.last_author !== "agent" ? TICKET_STATUS_LABEL[t.status] : "Team replied"}
          </p>
        </li>
      ))}
    </ul>
  );
}

export default function SupportPage() {
  return (
    <>
      <AccountHeading
        title="Support"
        intro={<>Your requests to our team and their replies. To ask something new, use the <Link href="/contact" className="text-ink underline underline-offset-4">contact page</Link>.</>}
      />
      <Suspense fallback={<Skeleton className="h-40" />}>
        <Tickets />
      </Suspense>
    </>
  );
}
