import Link from "next/link";
import { Suspense } from "react";
import { buttonClass } from "@/components/ui/button";
import { listTickets, TICKET_PAGE_SIZE, TICKET_VIEWS, type TicketView } from "@/database/admin/support";
import { AdminHeading, AdminSkeleton } from "@/features/admin/components/ui";
import { requireStaff } from "@/features/admin/guard";
import { CATEGORY_LABEL, TICKET_STATUS_STAFF_LABEL, type TicketCategory } from "@/features/support/format";

export const metadata = { title: "Support" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const when = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const VIEWS = Object.keys(TICKET_VIEWS) as TicketView[];
const VIA = { form: "Contact form", assistant: "Help chat", admin: "Staff" } as Record<string, string>;

async function Tickets({ searchParams }: { searchParams: PageProps<"/admin/support">["searchParams"] }) {
  await requireStaff("/admin/support");
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 80);
  const view = VIEWS.find((v) => v === one(sp.view)) ?? "open";
  const page = Math.max(1, Math.min(1000, Number.parseInt(one(sp.page), 10) || 1));
  const { tickets, total } = await listTickets({ q, view, page });
  const pages = Math.max(1, Math.ceil(total / TICKET_PAGE_SIZE));
  const href = (changes: { view?: TicketView; page?: number }) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    const v = changes.view ?? view;
    if (v !== "open") p.set("view", v);
    if (changes.page && changes.page > 1) p.set("page", String(changes.page));
    const s = p.toString();
    return `/admin/support${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <AdminHeading title="Support" intro="Requests from the contact form and the Help chat, latest activity first. “Customer replied” marks requests whose last message is not from the team." />
      <nav aria-label="Support views" className="mb-6 flex flex-wrap gap-2">
        {VIEWS.map((v) => (
          <Link key={v} href={href({ view: v })} aria-current={v === view ? "page" : undefined} className={`border px-3 py-1.5 text-sm ${v === view ? "border-ink bg-ink text-paper" : "border-line"}`}>
            {TICKET_VIEWS[v].label}
          </Link>
        ))}
      </nav>
      <form role="search" action="/admin/support" className="mb-6 flex flex-wrap items-end gap-3">
        {view !== "open" ? <input type="hidden" name="view" value={view} /> : null}
        <div className="min-w-48 flex-1">
          <label htmlFor="support-q" className="text-micro uppercase tracking-[0.12em]">Search</label>
          <input id="support-q" name="q" defaultValue={q} placeholder="Request number, email or subject" className="mt-2 block h-11 w-full border border-line bg-paper px-3 outline-none focus:border-ink" />
        </div>
        <button type="submit" className={buttonClass("secondary", "h-11")}>Search</button>
        {q ? <Link href={href({})} className="pb-3 text-sm underline underline-offset-4">Clear</Link> : null}
      </form>
      <p className="mb-2 text-sm text-ink-2">{total} {total === 1 ? "request" : "requests"}</p>
      {tickets.length ? (
        <ul aria-label="Support requests" className="divide-y divide-line border-y border-line">
          {tickets.map((t) => {
            const waiting = t.last_author !== "agent" && !["resolved", "closed"].includes(t.status);
            return (
              <li key={t.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 py-4 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_auto] md:items-center">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Link href={`/admin/support/${t.id}`} className="font-medium underline-offset-4 hover:underline [overflow-wrap:anywhere]">{t.subject || CATEGORY_LABEL[t.category as TicketCategory]}</Link>
                    {waiting ? <span className="border border-olive px-1.5 py-0.5 text-[10px] uppercase tracking-[0.12em] text-olive">Customer replied</span> : null}
                  </div>
                  <p className="truncate text-sm text-ink-2">{t.ticket_number} · {t.email}</p>
                </div>
                <p className="order-3 text-sm text-ink-2 md:order-none">
                  {CATEGORY_LABEL[t.category as TicketCategory]} · {VIA[t.created_via] ?? t.created_via}{t.orders ? ` · ${t.orders.order_number}` : ""}
                </p>
                <div className="text-right text-sm">
                  <p>{TICKET_STATUS_STAFF_LABEL[t.status]}</p>
                  <p className="text-xs text-ink-2">{when.format(new Date(t.last_message_at ?? t.created_at))}</p>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="border-y border-line py-6 text-sm text-ink-2">{q ? "Nothing matches." : view === "open" ? "No open requests." : "None here."}</p>
      )}
      {pages > 1 ? (
        <nav aria-label="Pages" className="mt-6 flex items-center justify-between text-sm">
          {page > 1 ? <Link href={href({ page: page - 1 })} className="underline underline-offset-4">← Previous</Link> : <span />}
          <span>Page {page} of {pages}</span>
          {page < pages ? <Link href={href({ page: page + 1 })} className="underline underline-offset-4">Next →</Link> : <span />}
        </nav>
      ) : null}
    </>
  );
}

export default function SupportPage({ searchParams }: PageProps<"/admin/support">) {
  return (
    <Suspense fallback={<AdminSkeleton className="h-[40rem]" />}>
      <Tickets searchParams={searchParams} />
    </Suspense>
  );
}
