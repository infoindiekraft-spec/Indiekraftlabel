import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getCustomer } from "@/database/admin/customers";
import { AdminHeading, AdminSkeleton } from "@/features/admin/components/ui";
import { requireStaff } from "@/features/admin/guard";
import { idSchema } from "@/features/admin/products/schemas";
import { StatusPill } from "@/features/orders/status-pill";
import { TICKET_STATUS_STAFF_LABEL } from "@/features/support/format";
import { formatINR } from "@/lib/money";
import { PAYMENT_STATUS_LABEL, RETURN_STATUS_LABEL } from "@/lib/order-status";

export const metadata = { title: "Customer" };

const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const heading = "text-micro uppercase tracking-[0.12em]";

async function Customer({ params }: { params: PageProps<"/admin/customers/[id]">["params"] }) {
  const { id } = await params;
  await requireStaff(`/admin/customers/${id}`);
  if (!idSchema.safeParse(id).success) notFound();
  const c = await getCustomer(id);
  if (!c) notFound();
  const returns = c.orders.flatMap((o) => o.returns.map((r) => ({ ...r, order: o })));

  return (
    <>
      <AdminHeading
        title={c.full_name || c.email}
        intro={`Joined ${day.format(new Date(c.created_at))}${c.last_sign_in_at ? ` · last signed in ${day.format(new Date(c.last_sign_in_at))}` : ""}`}
      />
      <div className="grid grid-cols-1 gap-12 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-12">
          <section aria-labelledby="customer-orders">
            <h2 id="customer-orders" className={heading}>Orders ({c.orders.length})</h2>
            {c.orders.length ? (
              <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
                {c.orders.map((o) => (
                  <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <Link href={`/admin/orders/${o.id}`} className="font-medium underline-offset-4 hover:underline">{o.order_number}</Link>
                      <p className="text-ink-2">{day.format(new Date(o.created_at))} · {PAYMENT_STATUS_LABEL[o.payment_status]}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span>{formatINR(o.total_paise)}</span>
                      <StatusPill status={o.status} />
                    </div>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-3 text-sm text-ink-2">No orders yet.</p>}
          </section>
          <section aria-labelledby="customer-returns">
            <h2 id="customer-returns" className={heading}>Returns</h2>
            {returns.length ? (
              <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
                {returns.map((r) => (
                  <li key={r.id} className="flex justify-between gap-3 py-3">
                    <Link href={`/admin/orders/${r.order.id}`} className="underline-offset-4 hover:underline">{r.order.order_number}</Link>
                    <span>{RETURN_STATUS_LABEL[r.status]}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-3 text-sm text-ink-2">No returns.</p>}
          </section>
          <section aria-labelledby="customer-tickets">
            <h2 id="customer-tickets" className={heading}>Support requests</h2>
            {c.tickets.length ? (
              <ul className="mt-3 divide-y divide-line border-y border-line text-sm">
                {c.tickets.map((t) => (
                  <li key={t.id} className="flex flex-wrap justify-between gap-3 py-3">
                    <span><Link href={`/admin/support/${t.id}`} className="font-medium underline-offset-4 hover:underline">{t.ticket_number}</Link> · {t.subject || t.category}</span>
                    <span className="text-ink-2">{day.format(new Date(t.created_at))} · {TICKET_STATUS_STAFF_LABEL[t.status]}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-3 text-sm text-ink-2">No support requests.</p>}
          </section>
        </div>
        <aside className="space-y-10 text-sm">
          <section aria-labelledby="customer-contact">
            <h2 id="customer-contact" className={heading}>Contact</h2>
            <p className="mt-3">{c.email}</p>
            {c.phone ? <p>{c.phone}</p> : null}
            {c.role && c.role !== "customer" ? <p className="mt-2 text-ink-2">Team role: {c.role}</p> : null}
          </section>
          <section aria-labelledby="customer-spend">
            <h2 id="customer-spend" className={heading}>Spent</h2>
            <p className="mt-3 text-base font-medium">{formatINR(Number(c.spent_paise))}</p>
            <p className="text-ink-2">Paid orders less completed refunds.</p>
          </section>
          <section aria-labelledby="customer-addresses">
            <h2 id="customer-addresses" className={heading}>Saved addresses</h2>
            {c.addresses.length ? (
              <ul className="mt-3 space-y-4">
                {c.addresses.map((a) => (
                  <li key={a.id}>
                    <address className="not-italic text-ink-2">
                      {[a.name, a.line1, a.line2, a.landmark, `${a.city}, ${a.state}`, a.pincode, a.phone].filter(Boolean).map((line) => <span key={line} className="block">{line}</span>)}
                    </address>
                    {a.is_default ? <p className="text-xs uppercase tracking-[0.12em]">Default</p> : null}
                  </li>
                ))}
              </ul>
            ) : <p className="mt-3 text-ink-2">None saved.</p>}
          </section>
        </aside>
      </div>
    </>
  );
}

export default function CustomerPage({ params }: PageProps<"/admin/customers/[id]">) {
  return (
    <>
      <Link href="/admin/customers" className="mb-6 inline-block text-sm underline underline-offset-4">← All customers</Link>
      <Suspense fallback={<AdminSkeleton className="h-[40rem]" />}>
        <Customer params={params} />
      </Suspense>
    </>
  );
}
