import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { queryProducts } from "@/database/catalogue/query";
import { SAMPLE_PRODUCTS } from "@/database/catalogue/sample-data";
import type { ProductQuery } from "@/types/catalogue";
import type { Database } from "@/types/database";

/*
 * The storefront has two catalogue sources: in-code sample data (no database) and the
 * Supabase SQL functions. With the seeded local database they must agree on filtering,
 * search and sorting. Runs only when the local stack is configured.
 */
// Next skips .env.local under NODE_ENV=test, so read the local stack settings directly.
if (!process.env.NEXT_PUBLIC_SUPABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const local = !!url && !!key && ["127.0.0.1", "localhost"].includes(new URL(url).hostname);
const db = local ? createClient<Database>(url!, key!, { auth: { persistSession: false } }) : null;

// The database cannot publish unpriced products, so compare against priced samples only.
const published = SAMPLE_PRODUCTS.filter((p) => p.price !== null);

async function fromDb(q: ProductQuery): Promise<string[]> {
  const { data, error } = await db!.rpc("search_products", {
    p_collection: q.collection,
    p_categories: q.categories,
    p_sizes: q.sizes,
    p_colours: q.colours,
    p_min_price: q.minPrice,
    p_max_price: q.maxPrice,
    p_in_stock_only: q.inStockOnly ?? false,
    p_search: q.search,
    p_flag: q.flag,
    p_sort: q.sort ?? "recommended",
    p_limit: 48,
  });
  if (error) throw error;
  const { data: rows, error: e2 } = await db!.from("products").select("id, slug").in("id", data.map((r) => r.id));
  if (e2) throw e2;
  const slug = new Map(rows.map((r) => [r.id, r.slug]));
  // Only the seeded sample products: ignore anything other tests created.
  const sampleSlugs = new Set(SAMPLE_PRODUCTS.map((p) => p.slug));
  return data.map((r) => slug.get(r.id)!).filter((s) => sampleSlugs.has(s));
}

const fromSample = (q: ProductQuery) => queryProducts(published, { ...q, pageSize: 48 }).items.map((p) => p.slug);

const CASES: [string, ProductQuery][] = [
  ["everything, recommended", {}],
  ["newest", { sort: "newest" }],
  ["price low to high", { sort: "price-asc" }],
  ["price high to low", { sort: "price-desc" }],
  ["best selling", { sort: "best-selling" }],
  ["category", { categories: ["trousers"], sort: "price-asc" }],
  ["collection", { collection: "sample-essentials", sort: "price-asc" }],
  ["size + colour on one variant", { sizes: ["XL"], colours: ["Olive"], sort: "price-asc" }],
  ["in stock only, size", { sizes: ["S"], inStockOnly: true, sort: "price-asc" }],
  ["price range", { minPrice: 200000, maxPrice: 280000, sort: "price-asc" }],
  ["flag new", { flag: "new", sort: "price-asc" }],
  ["search multi-term", { search: "linen sand", sort: "price-asc" }],
  ["search category word", { search: "shirt", sort: "price-asc" }],
  ["search no match", { search: "zzzz" }],
];

describe.skipIf(!local)("catalogue parity: sample source vs Supabase", () => {
  it.each(CASES)("%s", async (_name, q) => {
    expect(await fromDb(q)).toEqual(fromSample(q));
  });

  it("facets match", async () => {
    const { data, error } = await db!.rpc("catalogue_facets", { p_collection: "sample-collection-one" });
    if (error) throw error;
    const f = data as { categories: { slug: string }[]; priceRange: { min: number; max: number } };
    const scope = published.filter((p) => p.collectionSlugs.includes("sample-collection-one"));
    expect(f.categories.map((c) => c.slug).sort()).toEqual([...new Set(scope.map((p) => p.categorySlug))].sort());
    expect(f.priceRange).toEqual({
      min: Math.min(...scope.map((p) => p.price!)),
      max: Math.max(...scope.map((p) => p.price!)),
    });
  });

  it("anon cannot see draft products or raw inventory", async () => {
    const { data } = await db!.from("products").select("slug").eq("slug", "sample-knit-polo");
    expect(data).toEqual([]);
    const { data: inv } = await db!.from("inventory").select("*").limit(1);
    expect(inv).toEqual([]);
  });
});
