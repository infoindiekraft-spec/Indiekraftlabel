import Link from "next/link";
import { Suspense } from "react";
import { buttonClass } from "@/components/ui/button";
import { SampleBadge } from "@/components/ui/container";
import { listAdminOrders, ORDER_PAGE_SIZE, ORDER_VIEWS, type OrderView } from "@/database/admin/orders";
import { AdminHeading, AdminSkeleton } from "@/features/admin/components/ui";
import { requireStaff } from "@/features/admin/guard";
import { StatusPill } from "@/features/orders/status-pill";
import { formatINR } from "@/lib/money";
import { PAYMENT_STATUS_LABEL } from "@/lib/order-status";

export const metadata = { title: "Orders" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const when = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const VIEWS = Object.keys(ORDER_VIEWS) as OrderView[];

async function Orders({ searchParams }: { searchParams: PageProps<"/admin/orders">["searchParams"] }) {
  await requireStaff("/admin/orders");
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 80);
  const view = VIEWS.find((v) => v === one(sp.view)) ?? "all";
  const page = Math.max(1, Math.min(1000, Number.parseInt(one(sp.page), 10) || 1));
  const { orders, total } = await listAdminOrders({ q, view, page });
  const pages = Math.max(1, Math.ceil(total / ORDER_PAGE_SIZE));
  const href = (changes: { view?: OrderView; page?: number }) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    const v = changes.view ?? view;
    if (v !== "all") p.set("view", v);
    if (changes.page && changes.page > 1) p.set("page", String(changes.page));
    const s = p.toString();
    return `/admin/orders${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <AdminHeading title="Orders" intro="Newest first. Open an order to move it along, add tracking, handle a return or refund it." />
      <nav aria-label="Order views" className="mb-6 flex flex-wrap gap-2">
        {VIEWS.map((v) => (
          <Link key={v} href={href({ view: v })} aria-current={v === view ? "page" : undefined} className={`border px-3 py-1.5 text-sm ${v === view ? "border-ink bg-ink text-paper" : "border-line"}`}>
            {ORDER_VIEWS[v].label}
          </Link>
        ))}
      </nav>
      <form role="search" action="/admin/orders" className="mb-6 flex flex-wrap items-end gap-3">
        {view !== "all" ? <input type="hidden" name="view" value={view} /> : null}
        <div className="min-w-48 flex-1">
          <label htmlFor="orders-q" className="text-micro uppercase tracking-[0.12em]">Search</label>
          <input id="orders-q" name="q" defaultValue={q} placeholder="Order number, email or phone" className="mt-2 block h-11 w-full border border-line bg-paper px-3 outline-none focus:border-ink" />
        </div>
        <button type="submit" className={buttonClass("secondary", "h-11")}>Search</button>
        {q ? <Link href={href({})} className="pb-3 text-sm underline underline-offset-4">Clear</Link> : null}
      </form>
      <p className="mb-2 text-sm text-ink-2">{total} {total === 1 ? "order" : "orders"}</p>
      {orders.length ? (
        <ul aria-label="Orders" className="divide-y divide-line border-y border-line">
          {orders.map((o) => (
            <li key={o.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 py-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto_auto] md:items-center">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <Link href={`/admin/orders/${o.id}`} className="font-medium underline-offset-4 hover:underline">{o.order_number}</Link>
                  {o.mock ? <SampleBadge label="Test / mock" /> : null}
                </div>
                <p className="truncate text-sm text-ink-2">{o.name ? `${o.name} · ` : ""}{o.email}</p>
              </div>
              <p className="order-3 text-sm text-ink-2 md:order-none">
                {when.format(new Date(o.created_at))} · {o.items} {o.items === 1 ? "item" : "items"}
              </p>
              <p className="text-right font-medium md:order-none">{formatINR(o.total_paise)}</p>
              <div className="order-4 flex flex-wrap items-center justify-end gap-2 md:order-none md:flex-col md:items-end">
                <StatusPill status={o.status} />
                <span className="text-xs text-ink-2">{PAYMENT_STATUS_LABEL[o.payment_status]}</span>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="border-y border-line py-6 text-sm text-ink-2">{view === "all" && !q ? "No orders yet." : "Nothing matches."}</p>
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

export default function OrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  return (
    <Suspense fallback={<AdminSkeleton className="h-[40rem]" />}>
      <Orders searchParams={searchParams} />
    </Suspense>
  );
}
