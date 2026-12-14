import { z } from "zod";
import { SORT_OPTIONS, type ProductQuery, type SortOption } from "@/types/catalogue";

/**
 * URL <-> ProductQuery. Every value from the URL is validated; anything
 * malformed is dropped instead of erroring, so hand-edited links still work.
 */

type RawParams = Record<string, string | string[] | undefined>;

const list = (v: string | string[] | undefined) =>
  (Array.isArray(v) ? v : v ? [v] : [])
    .flatMap((s) => s.split(","))
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s.length <= 40)
    .slice(0, 20);

const rupees = z.coerce.number().int().min(0).max(10_000_000);
const sortValues = SORT_OPTIONS.map((o) => o.value) as [SortOption, ...SortOption[]];

export function parseProductQuery(raw: RawParams): ProductQuery {
  const first = (k: string) => (Array.isArray(raw[k]) ? raw[k][0] : raw[k]);
  const min = rupees.safeParse(first("min"));
  const max = rupees.safeParse(first("max"));
  const sort = z.enum(sortValues).safeParse(first("sort"));
  const page = z.coerce.number().int().min(1).max(1000).safeParse(first("page"));
  const flag = z.enum(["featured", "new", "best"]).safeParse(first("flag"));
  const q = z.string().trim().min(1).max(100).safeParse(first("q"));

  return {
    categories: list(raw.category),
    sizes: list(raw.size),
    colours: list(raw.colour),
    minPrice: min.success && first("min") !== "" ? min.data * 100 : undefined,
    maxPrice: max.success && first("max") !== "" ? max.data * 100 : undefined,
    inStockOnly: first("stock") === "1",
    sort: sort.success ? sort.data : "recommended",
    page: page.success ? page.data : 1,
    flag: flag.success ? flag.data : undefined,
    search: q.success ? q.data : undefined,
  };
}

/** Number of user-chosen filters (not sort or page), for the mobile button badge. */
export function activeFilterCount(q: ProductQuery): number {
  return (
    (q.categories?.length ?? 0) +
    (q.sizes?.length ?? 0) +
    (q.colours?.length ?? 0) +
    (q.minPrice !== undefined || q.maxPrice !== undefined ? 1 : 0) +
    (q.inStockOnly ? 1 : 0) +
    (q.flag ? 1 : 0)
  );
}

/** Rebuilds a query string, used for pagination and removable filter chips. */
export function toSearchString(q: ProductQuery, overrides: Partial<ProductQuery> = {}): string {
  const m = { ...q, ...overrides };
  const p = new URLSearchParams();
  m.categories?.forEach((v) => p.append("category", v));
  m.sizes?.forEach((v) => p.append("size", v));
  m.colours?.forEach((v) => p.append("colour", v));
  if (m.minPrice !== undefined) p.set("min", String(Math.floor(m.minPrice / 100)));
  if (m.maxPrice !== undefined) p.set("max", String(Math.floor(m.maxPrice / 100)));
  if (m.inStockOnly) p.set("stock", "1");
  if (m.flag) p.set("flag", m.flag);
  if (m.search) p.set("q", m.search);
  if (m.sort && m.sort !== "recommended") p.set("sort", m.sort);
  if (m.page && m.page > 1) p.set("page", String(m.page));
  const s = p.toString();
  return s ? `?${s}` : "";
}
