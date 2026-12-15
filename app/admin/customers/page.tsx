import Link from "next/link";
import { Suspense } from "react";
import { buttonClass } from "@/components/ui/button";
import { CUSTOMER_PAGE_SIZE, listCustomers } from "@/database/admin/customers";
import { AdminHeading, AdminSkeleton } from "@/features/admin/components/ui";
import { requireStaff } from "@/features/admin/guard";
import { formatINR } from "@/lib/money";

export const metadata = { title: "Customers" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

async function Customers({ searchParams }: { searchParams: PageProps<"/admin/customers">["searchParams"] }) {
  await requireStaff("/admin/customers");
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 80);
  const page = Math.max(1, Math.min(1000, Number.parseInt(one(sp.page), 10) || 1));
  const { customers, total } = await listCustomers({ q, page });
  const pages = Math.max(1, Math.ceil(total / CUSTOMER_PAGE_SIZE));
  const href = (p: number) => {
    const s = new URLSearchParams();
    if (q) s.set("q", q);
    if (p > 1) s.set("page", String(p));
    const t = s.toString();
    return `/admin/customers${t ? `?${t}` : ""}`;
  };

  return (
    <>
      <AdminHeading
        title="Customers"
        intro={<>People with an account, newest first. Spent is paid orders less completed refunds. Guests who checked out without an account are on the <Link href="/admin/orders" className="underline underline-offset-4">orders page</Link>; search by email.</>}
      />
      <form role="search" action="/admin/customers" className="mb-6 flex flex-wrap items-end gap-3">
        <div className="min-w-48 flex-1">
          <label htmlFor="customers-q" className="text-micro uppercase tracking-[0.12em]">Search</label>
          <input id="customers-q" name="q" defaultValue={q} placeholder="Name, email or phone" className="mt-2 block h-11 w-full border border-line bg-paper px-3 outline-none focus:border-ink" />
        </div>
        <button type="submit" className={buttonClass("secondary", "h-11")}>Search</button>
        {q ? <Link href="/admin/customers" className="pb-3 text-sm underline underline-offset-4">Clear</Link> : null}
      </form>
      <p className="mb-2 text-sm text-ink-2">{total} {total === 1 ? "customer" : "customers"}</p>
      {customers.length ? (
        <ul aria-label="Customers" className="divide-y divide-line border-y border-line">
          {customers.map((c) => (
            <li key={c.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 py-4 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_auto] md:items-center">
              <div className="min-w-0">
                <Link href={`/admin/customers/${c.id}`} className="font-medium underline-offset-4 hover:underline">{c.full_name || c.email}</Link>
                {c.role && c.role !== "customer" ? <span className="ml-2 border border-line px-1.5 py-0.5 text-[10px] uppercase tracking-[0.12em]">{c.role}</span> : null}
                <p className="truncate text-sm text-ink-2">{c.full_name ? c.email : null}{c.phone ? `${c.full_name ? " · " : ""}${c.phone}` : null}</p>
              </div>
              <p className="col-start-1 text-sm text-ink-2 md:col-start-auto">Joined {day.format(new Date(c.created_at))}{c.last_order_at ? ` · last order ${day.format(new Date(c.last_order_at))}` : ""}</p>
              <p className="row-start-1 text-right text-sm md:row-start-auto">
                <span className="font-medium">{formatINR(Number(c.spent_paise))}</span>
                <span className="block text-ink-2">{c.orders} {c.orders === 1 ? "order" : "orders"}</span>
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="border-y border-line py-6 text-sm text-ink-2">{q ? "Nothing matches." : "No customer accounts yet."}</p>
      )}
      {pages > 1 ? (
        <nav aria-label="Pages" className="mt-6 flex items-center justify-between text-sm">
          {page > 1 ? <Link href={href(page - 1)} className="underline underline-offset-4">← Previous</Link> : <span />}
          <span>Page {page} of {pages}</span>
          {page < pages ? <Link href={href(page + 1)} className="underline underline-offset-4">Next →</Link> : <span />}
        </nav>
      ) : null}
    </>
  );
}

export default function CustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  return (
    <Suspense fallback={<AdminSkeleton className="h-[40rem]" />}>
      <Customers searchParams={searchParams} />
    </Suspense>
  );
}
