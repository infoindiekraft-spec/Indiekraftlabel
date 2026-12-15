import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getTicket } from "@/database/account";
import { requireUser } from "@/features/auth/session";
import { CATEGORY_LABEL, TICKET_NUMBER, TICKET_STATUS_LABEL, type TicketCategory } from "@/features/support/format";
import { TicketReply } from "@/features/support/ticket-reply";
import { TicketThread } from "@/features/support/ticket-thread";
import { AccountHeading, dateFormat, Skeleton } from "../../ui";

export const metadata = { title: "Support request" };

async function Ticket({ params }: { params: PageProps<"/account/support/[ticketNumber]">["params"] }) {
  const { ticketNumber } = await params;
  const user = await requireUser(`/account/support/${encodeURIComponent(ticketNumber)}`);
  if (!TICKET_NUMBER.test(ticketNumber)) notFound();
  const t = await getTicket(user.id, ticketNumber);
  if (!t) notFound();
  return (
    <>
      <AccountHeading
        title={t.subject || CATEGORY_LABEL[t.category as TicketCategory]}
        intro={
          <>
            {t.ticket_number} · {CATEGORY_LABEL[t.category as TicketCategory]} · Opened {dateFormat.format(new Date(t.created_at))}
            {t.orders ? (
              <> · Order <Link href={`/account/orders/${t.orders.order_number}`} className="text-ink underline underline-offset-4">{t.orders.order_number}</Link></>
            ) : null}
          </>
        }
        action={<span className="border border-line px-3 py-1 text-sm">{TICKET_STATUS_LABEL[t.status]}</span>}
      />
      <div className="max-w-2xl space-y-10">
        <TicketThread messages={t.support_messages} audience="customer" />
        {t.status === "closed" ? (
          <p className="text-sm text-ink-2">This request is closed. To ask something else, use the <Link href="/contact" className="text-ink underline underline-offset-4">contact page</Link>.</p>
        ) : (
          <TicketReply ticketId={t.id} />
        )}
      </div>
    </>
  );
}

export default function TicketPage({ params }: PageProps<"/account/support/[ticketNumber]">) {
  return (
    <>
      <p className="mb-6 text-sm">
        <Link href="/account/support" className="underline underline-offset-4">← All requests</Link>
      </p>
      <Suspense fallback={<Skeleton className="h-80" />}>
        <Ticket params={params} />
      </Suspense>
    </>
  );
}
