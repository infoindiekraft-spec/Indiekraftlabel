import Link from "next/link";
import { Suspense } from "react";
import { buttonClass } from "@/components/ui/button";
import { INVENTORY_FILTERS, INVENTORY_PAGE_SIZE, listInventory, type InventoryFilter } from "@/database/admin/inventory";
import { AdminHeading, AdminSkeleton } from "@/features/admin/components/ui";
import { requireStaff } from "@/features/admin/guard";
import { StockRow } from "@/features/admin/inventory/components/stock-row";

export const metadata = { title: "Inventory" };

const FILTER_LABEL: Record<InventoryFilter, string> = { all: "All sizes", low: "Running low", out: "Sold out" };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

async function Inventory({ searchParams }: { searchParams: PageProps<"/admin/inventory">["searchParams"] }) {
  await requireStaff("/admin/inventory");
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 80);
  const filter = INVENTORY_FILTERS.find((f) => f === one(sp.stock)) ?? "all";
  const page = Math.max(1, Math.min(1000, Number.parseInt(one(sp.page), 10) || 1));
  const { rows, total } = await listInventory({ q, filter, page });
  const pages = Math.max(1, Math.ceil(total / INVENTORY_PAGE_SIZE));
  const href = (changes: { stock?: InventoryFilter; page?: number }) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    const f = changes.stock ?? filter;
    if (f !== "all") p.set("stock", f);
    if (changes.page && changes.page > 1) p.set("page", String(changes.page));
    const s = p.toString();
    return `/admin/inventory${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <AdminHeading
        title="Inventory"
        intro="Stock for every size. Held is reserved for orders waiting for payment (30 minutes); available is what customers can buy. Archived products are not listed."
      />
      <nav aria-label="Stock filter" className="mb-6 flex flex-wrap gap-2">
        {INVENTORY_FILTERS.map((f) => (
          <Link key={f} href={href({ stock: f })} aria-current={f === filter ? "page" : undefined} className={`border px-3 py-1.5 text-sm ${f === filter ? "border-ink bg-ink text-paper" : "border-line"}`}>
            {FILTER_LABEL[f]}
          </Link>
        ))}
      </nav>
      <form role="search" action="/admin/inventory" className="mb-6 flex flex-wrap items-end gap-3">
        {filter !== "all" ? <input type="hidden" name="stock" value={filter} /> : null}
        <div className="min-w-48 flex-1">
          <label htmlFor="inventory-q" className="text-micro uppercase tracking-[0.12em]">Search</label>
          <input id="inventory-q" name="q" defaultValue={q} placeholder="Product name or SKU" className="mt-2 block h-11 w-full border border-line bg-paper px-3 outline-none focus:border-ink" />
        </div>
        <button type="submit" className={buttonClass("secondary", "h-11")}>Search</button>
        {q ? <Link href={href({})} className="pb-3 text-sm underline underline-offset-4">Clear</Link> : null}
      </form>
      <p className="mb-2 text-sm text-ink-2">{total} {total === 1 ? "size" : "sizes"}</p>
      {rows.length ? (
        <ul aria-label="Stock by size" className="border-t border-line">
          {rows.map((row) => <StockRow key={row.variant_id} row={row} />)}
        </ul>
      ) : (
        <p className="border-t border-line py-6 text-sm text-ink-2">{filter === "all" && !q ? "No sizes yet. Add sizes on a product's page." : "Nothing matches."}</p>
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

export default function InventoryPage({ searchParams }: PageProps<"/admin/inventory">) {
  return (
    <Suspense fallback={<AdminSkeleton className="h-[40rem]" />}>
      <Inventory searchParams={searchParams} />
    </Suspense>
  );
}
