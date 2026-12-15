import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { SampleBadge } from "@/components/ui/container";
import { DASHBOARD_RANGES, getDashboard, type Dashboard } from "@/database/admin/dashboard";
import { AdminHeading, AdminSkeleton } from "@/features/admin/components/ui";
import { RevenueChart } from "@/features/admin/dashboard/revenue-chart";
import { niceTicks, parseRange, periodDelta } from "@/features/admin/dashboard/scale";
import { requireStaff } from "@/features/admin/guard";
import { formatINR } from "@/lib/money";
import { ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL } from "@/lib/order-status";

export const metadata = { title: "Overview" };

const shortDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const orderTime = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const plain = new Intl.NumberFormat("en-IN");

function RangeFilter({ current }: { current: number }) {
  return (
    <nav aria-label="Period" className="flex gap-1 text-sm">
      {DASHBOARD_RANGES.map((d) => (
        <Link
          key={d}
          href={`/admin?range=${d}`}
          aria-current={d === current ? "page" : undefined}
          className={`border px-3 py-1.5 ${d === current ? "border-ink bg-ink text-paper" : "border-line hover:border-ink"}`}
        >
          {d} days
        </Link>
      ))}
    </nav>
  );
}

function Tile({ label, value, note }: { label: string; value: string; note?: ReactNode }) {
  return (
    <div className="border-t border-line pt-4">
      <dt className="text-sm text-ink-2">{label}</dt>
      <dd className="mt-1 text-3xl font-semibold tabular-nums">{value}</dd>
      {note ? <dd className="mt-1 text-sm text-ink-2">{note}</dd> : null}
    </div>
  );
}

function DeltaNote({ current, previous, days }: { current: number; previous: number; days: number }) {
  const d = periodDelta(current, previous);
  if (d.percent === null) return <>{previous === 0 && current === 0 ? "No sales in the previous period either" : `None in the previous ${days} days`}</>;
  if (d.direction === "flat") return <>Same as the previous {days} days</>;
  const up = d.direction === "up";
  return (
    <span className={up ? "text-success" : "text-danger"}>
      <span aria-hidden="true">{up ? "▲" : "▼"}</span> {up ? "Up" : "Down"} {Math.abs(d.percent)}%{" "}
      <span className="text-ink-2">vs previous {days} days</span>
    </span>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-12">
      <h2 className="text-micro uppercase tracking-[0.12em]">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Figures({ data }: { data: Dashboard }) {
  const average = data.orders ? Math.round(data.revenue_paise / data.orders) : 0;
  return (
    <>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-4">
        <Tile label="Revenue" value={formatINR(data.revenue_paise)} note={<DeltaNote current={data.revenue_paise} previous={data.previous_revenue_paise} days={data.days} />} />
        <Tile label="Orders" value={plain.format(data.orders)} note={<DeltaNote current={data.orders} previous={data.previous_orders} days={data.days} />} />
        <Tile label="Average order" value={data.orders ? formatINR(average) : "—"} />
        <Tile label="Customers" value={plain.format(data.customers)} note={`${plain.format(data.new_customers)} new in this period`} />
      </dl>
      <Section title="Needs attention">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-4">
          <Tile label="To fulfil" value={plain.format(data.to_fulfil)} note="Paid, not yet shipped" />
          <Tile label="In transit" value={plain.format(data.in_transit)} note={`${plain.format(data.delivered)} delivered in this period`} />
          <Tile label="Awaiting payment" value={plain.format(data.awaiting_payment)} note="Holding stock for up to 30 minutes" />
          <Tile label="Low stock" value={plain.format(data.low_stock_total)} note="Sizes at or below their threshold" />
        </dl>
      </Section>
    </>
  );
}

function BestSellers({ data }: { data: Dashboard }) {
  if (!data.best_sellers.length) return <p className="text-sm text-ink-2">No sales in this period.</p>;
  return (
    <table className="w-full text-left text-sm tabular-nums">
      <thead className="text-ink-2">
        <tr>
          <th scope="col" className="pb-2 font-normal">Product</th>
          <th scope="col" className="pb-2 text-right font-normal">Units</th>
          <th scope="col" className="pb-2 text-right font-normal">Revenue</th>
        </tr>
      </thead>
      <tbody>
        {data.best_sellers.map((b) => (
          <tr key={b.product_id ?? b.name} className="border-t border-line">
            <th scope="row" className="py-2 pr-4 font-normal">{b.name}</th>
            <td className="py-2 text-right">{b.units}</td>
            <td className="py-2 text-right">{formatINR(b.revenue_paise)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function LowStock({ data }: { data: Dashboard }) {
  if (!data.low_stock.length) return <p className="text-sm text-ink-2">Every size is above its low-stock threshold.</p>;
  return (
    <>
      <table className="w-full text-left text-sm tabular-nums">
        <thead className="text-ink-2">
          <tr>
            <th scope="col" className="pb-2 font-normal">Product</th>
            <th scope="col" className="pb-2 font-normal">Size · colour</th>
            <th scope="col" className="pb-2 text-right font-normal">Available</th>
          </tr>
        </thead>
        <tbody>
          {data.low_stock.map((l) => (
            <tr key={l.variant_id} className="border-t border-line">
              <th scope="row" className="py-2 pr-4 font-normal">
                {l.name}
                <span className="block text-xs text-ink-2">{l.sku}</span>
              </th>
              <td className="py-2 pr-4">{l.size} · {l.colour}</td>
              <td className={`py-2 text-right ${l.available <= 0 ? "text-danger" : ""}`}>
                {l.available <= 0 ? "Sold out" : l.available}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {data.low_stock_total > data.low_stock.length ? (
        <p className="mt-2 text-sm text-ink-2">Showing the {data.low_stock.length} lowest of {data.low_stock_total}.</p>
      ) : null}
      <p className="mt-3 flex gap-4 text-sm">
        <Link href="/admin/inventory?stock=low" className="underline underline-offset-4">Running low</Link>
        <Link href="/admin/inventory?stock=out" className="underline underline-offset-4">Sold out</Link>
      </p>
    </>
  );
}

function RecentOrders({ data }: { data: Dashboard }) {
  if (!data.recent_orders.length) return <p className="text-sm text-ink-2">No orders yet.</p>;
  return (
    <div className="-mx-gutter overflow-x-auto px-gutter">
      <table className="w-full min-w-[640px] text-left text-sm tabular-nums">
        <thead className="text-ink-2">
          <tr>
            <th scope="col" className="pb-2 font-normal">Order</th>
            <th scope="col" className="pb-2 font-normal">Placed</th>
            <th scope="col" className="pb-2 font-normal">Customer</th>
            <th scope="col" className="pb-2 font-normal">Status</th>
            <th scope="col" className="pb-2 font-normal">Payment</th>
            <th scope="col" className="pb-2 text-right font-normal">Total</th>
          </tr>
        </thead>
        <tbody>
          {data.recent_orders.map((o) => (
            <tr key={o.id} className="border-t border-line">
              <th scope="row" className="whitespace-nowrap py-2 pr-4 font-medium">{o.order_number}</th>
              <td className="py-2 pr-4 whitespace-nowrap">{orderTime.format(new Date(o.created_at))}</td>
              <td className="max-w-48 truncate py-2 pr-4">{o.email}</td>
              <td className="py-2 pr-4">{ORDER_STATUS_LABEL[o.status] ?? o.status}</td>
              <td className="py-2 pr-4">{PAYMENT_STATUS_LABEL[o.payment_status] ?? o.payment_status}</td>
              <td className="py-2 text-right">{formatINR(o.total_paise)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

async function Overview({ searchParams }: { searchParams: PageProps<"/admin">["searchParams"] }) {
  await requireStaff("/admin");
  const range = parseRange((await searchParams).range);
  const data = await getDashboard(range);
  const max = Math.max(0, ...data.daily.map((d) => d.revenue_paise));
  return (
    <>
      <AdminHeading
        title="Overview"
        intro={`Last ${data.days} days, India time (${shortDate.format(new Date(`${data.from}T00:00:00Z`))} – ${shortDate.format(new Date(`${data.to}T00:00:00Z`))}). Revenue counts paid orders that are not cancelled, returned or refunded, GST included.`}
        action={<RangeFilter current={data.days} />}
      />
      {data.mock_orders > 0 ? (
        <p className="mb-8 flex flex-wrap items-center gap-2 text-sm text-ink-2">
          <SampleBadge label="TEST/MOCK" /> {plain.format(data.mock_orders)} of these orders were paid with the test payment provider; no money moved.
        </p>
      ) : null}
      <Figures data={data} />
      <Section title="Revenue by day">
        <RevenueChart days={data.daily} ticks={niceTicks(max)} />
      </Section>
      <div className="grid grid-cols-1 gap-x-12 xl:grid-cols-2">
        <Section title="Best sellers">
          <BestSellers data={data} />
        </Section>
        <Section title="Low stock">
          <LowStock data={data} />
        </Section>
      </div>
      <Section title="Recent orders">
        <RecentOrders data={data} />
      </Section>
    </>
  );
}

export default function AdminOverviewPage({ searchParams }: PageProps<"/admin">) {
  return (
    <Suspense fallback={<AdminSkeleton className="h-[40rem]" />}>
      <Overview searchParams={searchParams} />
    </Suspense>
  );
}
