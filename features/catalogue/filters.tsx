"use client";

import { SlidersHorizontal } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { type FormEvent, useState, useTransition } from "react";
import { Drawer } from "@/components/ui/drawer";
import type { FacetValues, ProductQuery, SortOption } from "@/types/catalogue";
import { SORT_OPTIONS } from "@/types/catalogue";

/** Serialises the filter form, dropping empty values so URLs stay tidy. */
function formToSearch(form: HTMLFormElement): string {
  const params = new URLSearchParams();
  for (const [k, v] of new FormData(form)) {
    if (typeof v === "string" && v.trim() !== "") params.append(k, v.trim());
  }
  params.delete("page"); // any filter change starts from page 1
  const s = params.toString();
  return s ? `?${s}` : "";
}

function FilterFields({ facets, query, idPrefix }: { facets: FacetValues; query: ProductQuery; idPrefix: string }) {
  const minRupees = query.minPrice !== undefined ? query.minPrice / 100 : "";
  const maxRupees = query.maxPrice !== undefined ? query.maxPrice / 100 : "";
  return (
    <div className="space-y-8">
      {/* Keep non-filter state when filters change. */}
      {query.flag && <input type="hidden" name="flag" value={query.flag} />}
      {query.search && <input type="hidden" name="q" value={query.search} />}
      {query.sort && query.sort !== "recommended" && <input type="hidden" name="sort" value={query.sort} />}

      {facets.categories.length > 1 && (
        <fieldset>
          <legend className="text-micro uppercase tracking-[0.12em]">Category</legend>
          <div className="mt-3 space-y-2">
            {facets.categories.map((c) => (
              <label key={c.slug} className="flex cursor-pointer items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  name="category"
                  value={c.slug}
                  defaultChecked={query.categories?.includes(c.slug)}
                  className="h-4 w-4 accent-ink"
                />
                {c.name}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {facets.sizes.length > 0 && (
        <fieldset>
          <legend className="text-micro uppercase tracking-[0.12em]">Size</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {facets.sizes.map((s) => (
              <label key={s} className="cursor-pointer">
                <input
                  type="checkbox"
                  name="size"
                  value={s}
                  defaultChecked={query.sizes?.includes(s)}
                  className="peer sr-only"
                />
                <span className="flex h-10 min-w-11 items-center justify-center border border-line px-2 text-sm peer-checked:border-ink peer-checked:bg-ink peer-checked:text-paper peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-olive">
                  {s}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {facets.colours.length > 0 && (
        <fieldset>
          <legend className="text-micro uppercase tracking-[0.12em]">Colour</legend>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {facets.colours.map((c) => (
              <label key={c.name} className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="colour"
                  value={c.name}
                  defaultChecked={query.colours?.includes(c.name)}
                  className="peer sr-only"
                />
                <span
                  className="h-5 w-5 rounded-full border-2 border-paper outline outline-1 outline-line peer-checked:outline-2 peer-checked:outline-ink peer-focus-visible:outline-olive"
                  style={{ background: c.hex }}
                />
                {c.name}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <fieldset>
        <legend className="text-micro uppercase tracking-[0.12em]">Price (₹)</legend>
        <div className="mt-3 flex items-center gap-2">
          <label className="sr-only" htmlFor={`${idPrefix}-min`}>
            Minimum price in rupees
          </label>
          <input
            id={`${idPrefix}-min`}
            name="min"
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            placeholder={facets.priceRange ? String(Math.floor(facets.priceRange.min / 100)) : "Min"}
            defaultValue={minRupees}
            className="h-10 w-full rounded-[2px] border border-line bg-transparent px-3 text-sm"
          />
          <span aria-hidden>–</span>
          <label className="sr-only" htmlFor={`${idPrefix}-max`}>
            Maximum price in rupees
          </label>
          <input
            id={`${idPrefix}-max`}
            name="max"
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            placeholder={facets.priceRange ? String(Math.ceil(facets.priceRange.max / 100)) : "Max"}
            defaultValue={maxRupees}
            className="h-10 w-full rounded-[2px] border border-line bg-transparent px-3 text-sm"
          />
        </div>
      </fieldset>

      <label className="flex cursor-pointer items-center gap-3 text-sm">
        <input type="checkbox" name="stock" value="1" defaultChecked={query.inStockOnly} className="h-4 w-4 accent-ink" />
        In stock only
      </label>
    </div>
  );
}

function useFilterNavigation() {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const navigate = (search: string) =>
    startTransition(() => router.replace(`${pathname}${search}`, { scroll: false }));
  return { pathname, pending, navigate };
}

type FilterProps = { facets: FacetValues; query: ProductQuery; activeCount: number; total: number };

/** Desktop sidebar: checkboxes apply immediately; price applies on Enter or Apply. */
export function FilterSidebar({ facets, query, activeCount, total }: FilterProps) {
  const { pathname, pending, navigate } = useFilterNavigation();
  return (
    <>
      <form
        // Remount when the URL-derived query changes so defaults stay in sync.
        key={JSON.stringify(query)}
        method="get"
        action={pathname}
        onChange={(e: FormEvent<HTMLFormElement>) => {
          if ((e.target as HTMLInputElement).type === "checkbox") navigate(formToSearch(e.currentTarget));
        }}
        onSubmit={(e) => {
          e.preventDefault();
          navigate(formToSearch(e.currentTarget));
        }}
        aria-label="Filter products"
        aria-busy={pending}
      >
        <FilterFields facets={facets} query={query} idPrefix="filter-d" />
        <div className="mt-8 flex items-center gap-4">
          <button type="submit" className="h-10 border border-ink px-4 text-micro uppercase tracking-[0.12em] hover:bg-ink hover:text-paper">
            Apply
          </button>
          {activeCount > 0 && (
            <button type="button" onClick={() => navigate("")} className="text-xs underline underline-offset-4">
              Clear all
            </button>
          )}
        </div>
      </form>
      <p className="sr-only" role="status" aria-live="polite">
        {pending ? "Updating results" : `${total} ${total === 1 ? "product" : "products"}`}
      </p>
    </>
  );
}

/** Mobile: a Filters button that opens a bottom sheet with the same fields. */
export function MobileFilters({ facets, query, activeCount }: FilterProps) {
  const { pathname, navigate } = useFilterNavigation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-10 items-center gap-2 border border-line px-4 text-micro uppercase tracking-[0.12em]"
      >
        <SlidersHorizontal size={16} strokeWidth={1.5} aria-hidden />
        Filters{activeCount > 0 ? ` (${activeCount})` : ""}
      </button>
      <Drawer open={open} onClose={() => setOpen(false)} side="bottom" title="Filters">
        <form
          method="get"
          action={pathname}
          onSubmit={(e) => {
            e.preventDefault();
            navigate(formToSearch(e.currentTarget));
            setOpen(false);
          }}
          className="p-5"
        >
          <FilterFields facets={facets} query={query} idPrefix="filter-m" />
          <div className="sticky bottom-0 -mx-5 mt-8 flex gap-3 border-t border-line bg-paper p-5">
            <button
              type="button"
              onClick={() => {
                navigate("");
                setOpen(false);
              }}
              className="h-12 flex-1 border border-ink text-micro uppercase tracking-[0.12em]"
            >
              Clear all
            </button>
            <button type="submit" className="h-12 flex-1 bg-olive text-micro uppercase tracking-[0.12em] text-paper hover:bg-ink">
              Show results
            </button>
          </div>
        </form>
      </Drawer>
    </>
  );
}

export function SortSelect({ query }: { query: ProductQuery }) {
  const router = useRouter();
  const pathname = usePathname();
  const [, startTransition] = useTransition();
  return (
    <label className="inline-flex items-center gap-2 text-sm">
      <span className="text-micro uppercase tracking-[0.12em] text-ink-2">Sort</span>
      <select
        value={query.sort ?? "recommended"}
        onChange={(e) => {
          const params = new URLSearchParams(window.location.search);
          const v = e.target.value as SortOption;
          if (v === "recommended") params.delete("sort");
          else params.set("sort", v);
          params.delete("page");
          const s = params.toString();
          startTransition(() => router.replace(`${pathname}${s ? `?${s}` : ""}`, { scroll: false }));
        }}
        className="h-10 rounded-[2px] border border-line bg-transparent px-2"
      >
        {SORT_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
