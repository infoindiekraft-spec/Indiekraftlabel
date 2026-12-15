import Link from "next/link";
import { Suspense } from "react";
import { buttonClass } from "@/components/ui/button";
import { SampleBadge } from "@/components/ui/container";
import { ADMIN_PAGE_SIZE, listAdminProducts, listCategoriesForAdmin, type ProductStatus } from "@/database/admin/products";
import { AdminHeading, AdminSkeleton } from "@/features/admin/components/ui";
import { requireStaff } from "@/features/admin/guard";
import { formatINR } from "@/lib/money";

export const metadata = { title: "Products" };

const STATUS_LABEL: Record<ProductStatus, string> = { draft: "Draft", active: "On sale", archived: "Archived" };
const updated = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

async function Products({ searchParams }: { searchParams: PageProps<"/admin/products">["searchParams"] }) {
  await requireStaff("/admin/products");
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 80);
  const status = (["draft", "active", "archived"] as const).find((s) => s === one(sp.status));
  const categories = await listCategoriesForAdmin();
  const categoryId = categories.find((c) => c.id === one(sp.category))?.id;
  const page = Math.max(1, Math.min(1000, Number.parseInt(one(sp.page), 10) || 1));
  const { products, total } = await listAdminProducts({ q, status, categoryId, page });
  const pages = Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE));
  const pageHref = (n: number) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (status) p.set("status", status);
    if (categoryId) p.set("category", categoryId);
    if (n > 1) p.set("page", String(n));
    const s = p.toString();
    return `/admin/products${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <AdminHeading
        title="Products"
        intro={`${total} ${total === 1 ? "product" : "products"}${q || status || categoryId ? " match these filters" : ""}.`}
        action={<Link href="/admin/products/new" className={buttonClass("primary")}>New product</Link>}
      />
      {one(sp.deleted) ? <p role="status" className="mb-6 border border-success px-4 py-3 text-sm text-success">Product deleted.</p> : null}

      <form role="search" action="/admin/products" className="mb-8 flex flex-wrap items-end gap-3">
        <div className="min-w-48 flex-1">
          <label htmlFor="products-q" className="text-micro uppercase tracking-[0.12em]">Search</label>
          <input id="products-q" name="q" defaultValue={q} placeholder="Name or SKU" className="mt-2 block h-11 w-full border border-line bg-paper px-3 outline-none focus:border-ink" />
        </div>
        <div>
          <label htmlFor="products-status" className="text-micro uppercase tracking-[0.12em]">Status</label>
          <select id="products-status" name="status" defaultValue={status ?? ""} className="mt-2 block h-11 border border-line bg-paper px-3">
            <option value="">All</option>
            <option value="active">On sale</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>
        </div>
        <div>
          <label htmlFor="products-category" className="text-micro uppercase tracking-[0.12em]">Category</label>
          <select id="products-category" name="category" defaultValue={categoryId ?? ""} className="mt-2 block h-11 border border-line bg-paper px-3">
            <option value="">All</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <button type="submit" className={buttonClass("secondary", "h-11")}>Filter</button>
        {q || status || categoryId ? <Link href="/admin/products" className="pb-3 text-sm underline underline-offset-4">Clear</Link> : null}
      </form>

      {products.length ? (
        <div className="-mx-gutter overflow-x-auto px-gutter">
          <table className="w-full min-w-[720px] text-left text-sm tabular-nums">
            <thead className="text-ink-2">
              <tr>
                <th scope="col" className="pb-2 font-normal">Product</th>
                <th scope="col" className="pb-2 font-normal">Status</th>
                <th scope="col" className="pb-2 font-normal">Category</th>
                <th scope="col" className="pb-2 text-right font-normal">Price</th>
                <th scope="col" className="pb-2 text-right font-normal">Sizes</th>
                <th scope="col" className="pb-2 text-right font-normal">Available</th>
                <th scope="col" className="pb-2 pl-4 font-normal">Updated</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id} className="border-t border-line align-top">
                  <th scope="row" className="py-3 pr-4 font-normal">
                    <Link href={`/admin/products/${p.id}`} className="font-medium underline-offset-4 hover:underline">{p.name}</Link>
                    <span className="mt-0.5 flex items-center gap-2 text-xs text-ink-2">{p.sku}{p.is_sample ? <SampleBadge /> : null}</span>
                  </th>
                  <td className="py-3 pr-4">{STATUS_LABEL[p.status]}</td>
                  <td className="py-3 pr-4">{p.category ?? "—"}</td>
                  <td className="py-3 text-right">{p.price_paise == null ? <span className="text-ink-2">Not set</span> : formatINR(p.price_paise)}</td>
                  <td className="py-3 text-right">{p.activeVariants}{p.variants > p.activeVariants ? <span className="text-ink-2"> / {p.variants}</span> : null}</td>
                  <td className={`py-3 text-right ${p.available === 0 && p.status === "active" ? "text-danger" : ""}`}>{p.available}</td>
                  <td className="whitespace-nowrap py-3 pl-4">{updated.format(new Date(p.updated_at))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-ink-2">{q || status || categoryId ? "No products match these filters." : "No products yet. Create the first one."}</p>
      )}

      {pages > 1 ? (
        <nav aria-label="Pages" className="mt-8 flex items-center gap-4 text-sm">
          {page > 1 ? <Link href={pageHref(page - 1)} className="underline underline-offset-4">Previous</Link> : null}
          <span>Page {page} of {pages}</span>
          {page < pages ? <Link href={pageHref(page + 1)} className="underline underline-offset-4">Next</Link> : null}
        </nav>
      ) : null}
    </>
  );
}

export default function AdminProductsPage({ searchParams }: PageProps<"/admin/products">) {
  return (
    <Suspense fallback={<AdminSkeleton className="h-96" />}>
      <Products searchParams={searchParams} />
    </Suspense>
  );
}
