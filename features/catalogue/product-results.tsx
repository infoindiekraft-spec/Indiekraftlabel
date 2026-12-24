import { X } from "lucide-react";
import Link from "next/link";
import { ProductCard } from "@/components/product/product-card";
import { buttonClass } from "@/components/ui/button";
import { QuickViewButton } from "@/features/product/quick-view";
import { formatINR } from "@/lib/money";
import type { FacetValues, ProductPage, ProductQuery } from "@/types/catalogue";
import { FilterSidebar, MobileFilters, SortSelect } from "./filters";
import { activeFilterCount, toSearchString } from "./search-params";

type Chip = { label: string; href: string };

function chipsFor(q: ProductQuery, base: string, facets: FacetValues): Chip[] {
  const href = (o: Partial<ProductQuery>) => `${base}${toSearchString(q, { ...o, page: 1 })}`;
  const catName = (slug: string) => facets.categories.find((c) => c.slug === slug)?.name ?? slug;
  const chips: Chip[] = [];
  q.categories?.forEach((c) => chips.push({ label: catName(c), href: href({ categories: q.categories?.filter((x) => x !== c) }) }));
  q.sizes?.forEach((s) => chips.push({ label: `Size ${s}`, href: href({ sizes: q.sizes?.filter((x) => x !== s) }) }));
  q.colours?.forEach((c) => chips.push({ label: c, href: href({ colours: q.colours?.filter((x) => x !== c) }) }));
  if (q.minPrice !== undefined || q.maxPrice !== undefined) {
    const label =
      q.minPrice !== undefined && q.maxPrice !== undefined
        ? `${formatINR(q.minPrice)} – ${formatINR(q.maxPrice)}`
        : q.minPrice !== undefined
          ? `From ${formatINR(q.minPrice)}`
          : `Up to ${formatINR(q.maxPrice!)}`;
    chips.push({ label, href: href({ minPrice: undefined, maxPrice: undefined }) });
  }
  if (q.inStockOnly) chips.push({ label: "In stock", href: href({ inStockOnly: false }) });
  if (q.flag) {
    const label = { new: "New arrivals", best: "Best sellers", featured: "Featured" }[q.flag];
    chips.push({ label, href: href({ flag: undefined }) });
  }
  return chips;
}

export function ProductResults({
  result,
  query,
  facets,
  basePath,
}: {
  result: ProductPage;
  query: ProductQuery;
  facets: FacetValues;
  basePath: string;
}) {
  const chips = chipsFor(query, basePath, facets);
  const active = activeFilterCount(query);
  const only = query.categories?.length === 1 ? query.categories[0] : undefined;
  const types = [
    { name: "All", slug: undefined, current: !query.categories?.length },
    ...facets.categories.map((c) => ({ ...c, current: c.slug === only })),
  ];

  return (
    <div className="grid gap-8 lg:grid-cols-[240px_1fr] lg:gap-12">
      <aside className="hidden lg:block">
        <FilterSidebar facets={facets} query={query} activeCount={active} total={result.total} />
      </aside>

      <div className="min-w-0">
        {facets.categories.length > 1 && (
          <nav aria-label="Product type" className="mb-6">
            <ul className="flex flex-wrap gap-2">
              {types.map((t) => (
                <li key={t.slug ?? "all"}>
                  <Link
                    href={`${basePath}${toSearchString(query, { categories: t.slug ? [t.slug] : undefined, page: 1 })}`}
                    scroll={false}
                    aria-current={t.current ? "true" : undefined}
                    className={`inline-flex min-h-10 items-center border px-4 text-sm ${
                      t.current ? "border-olive bg-olive text-paper" : "border-line hover:border-ink"
                    }`}
                  >
                    {t.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
          <div className="flex items-center gap-3">
            <div className="lg:hidden">
              <MobileFilters facets={facets} query={query} activeCount={active} total={result.total} />
            </div>
            <p data-result-count className="text-sm text-ink-2">
              {result.total} {result.total === 1 ? "product" : "products"}
            </p>
          </div>
          <SortSelect query={query} />
        </div>

        {chips.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-2" aria-label="Active filters">
            {chips.map((c) => (
              <li key={c.label}>
                <Link
                  href={c.href}
                  scroll={false}
                  className="inline-flex items-center gap-1.5 border border-line px-3 py-1.5 text-xs hover:border-ink"
                  aria-label={`Remove filter: ${c.label}`}
                >
                  {c.label} <X size={12} aria-hidden />
                </Link>
              </li>
            ))}
            <li>
              <Link href={basePath} scroll={false} className="inline-flex py-1.5 text-xs underline underline-offset-4">
                Clear all
              </Link>
            </li>
          </ul>
        )}

        {result.items.length === 0 ? (
          <div className="py-24 text-center">
            <p className="font-display text-3xl">No products match these filters.</p>
            <p className="mt-3 text-ink-2">Try removing a filter or two.</p>
            <Link href={basePath} className={buttonClass("secondary", "mt-8")}>
              Clear filters
            </Link>
          </div>
        ) : (
          <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 md:gap-x-6">
            {result.items.map((p, i) => (
              <li key={p.id}>
                <ProductCard
                  product={p}
                  preload={i < 2}
                  sizes="(min-width: 1024px) 26vw, (min-width: 768px) 33vw, 50vw"
                  actions={<QuickViewButton product={p} />}
                />
              </li>
            ))}
          </ul>
        )}

        {result.pageCount > 1 && (
          <nav aria-label="Pagination" className="mt-16 flex items-center justify-center gap-1">
            {Array.from({ length: result.pageCount }, (_, i) => i + 1).map((n) => (
              <Link
                key={n}
                href={`${basePath}${toSearchString(query, { page: n })}`}
                aria-current={n === result.page ? "page" : undefined}
                className={`flex h-10 min-w-10 items-center justify-center px-2 text-sm ${
                  n === result.page ? "bg-ink text-paper" : "hover:bg-paper-2"
                }`}
              >
                {n}
              </Link>
            ))}
          </nav>
        )}
      </div>
    </div>
  );
}
