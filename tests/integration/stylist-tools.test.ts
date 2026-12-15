// @vitest-environment node
import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Database } from "@/types/database";

vi.mock("server-only", () => ({}));
// Outside Next the catalogue's cache helpers are no-ops.
vi.mock("next/cache", () => ({ cacheTag: () => {}, cacheLife: () => {} }));

/*
 * The stylist's tools against the local database: real prices, live stock, checked input,
 * and add_to_cart only proposing (never adding). Uses its own temporary product.
 */
if (!process.env.NEXT_PUBLIC_SUPABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const local = !!url && !!process.env.SUPABASE_SERVICE_ROLE_KEY && ["127.0.0.1", "localhost"].includes(new URL(url).hostname);
const db = local ? createClient<Database>(url!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } }) : null;

const key = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const slug = `e2e-test-product-stylist-${key}`;
const variants: Record<string, string> = {};

type Tools = typeof import("@/features/stylist/tools").STYLIST_TOOLS;
let tools: Tools;
const tool = (name: string) => tools.find((t) => t.name === name)!;
async function run(name: string, input: unknown) {
  const t = tool(name);
  const parsed = t.input.safeParse(input);
  if (!parsed.success) throw new Error(`invalid: ${parsed.error.issues[0].message}`);
  return t.run(parsed.data as never, {});
}

describe.skipIf(!local)("stylist tools (database)", () => {
  beforeAll(async () => {
    ({ STYLIST_TOOLS: tools } = await import("@/features/stylist/tools"));
    const { data: product, error } = await db!
      .from("products")
      .insert({ name: `Stylist Test Kurta ${key}`, slug, sku: `E2E-ST-${key}`, price_paise: 149900, mrp_paise: 179900, status: "active", is_sample: true })
      .select("id")
      .single();
    if (error) throw error;
    const rows = [
      ["M", "Indigo", 4],
      ["L", "Indigo", 0],
      ["M", "Rust", 2],
    ] as const;
    for (const [i, [size, colour, onHand]] of rows.entries()) {
      const { data: v, error: ve } = await db!
        .from("product_variants")
        .insert({ product_id: product.id, sku: `E2E-ST-${key}-${i}`, size, colour, colour_hex: "#223355", sort_order: i })
        .select("id")
        .single();
      if (ve) throw ve;
      await db!.from("inventory").update({ on_hand: onHand }).eq("variant_id", v.id);
      variants[`${size}-${colour}`] = v.id;
    }
  });
  afterAll(async () => {
    await db!.from("products").delete().eq("slug", slug);
  });

  it("finds products with real prices and live sizes, within a budget", async () => {
    const found = await run("search_products", { query: `kurta ${key}` });
    const model = found.forModel as { products: Record<string, unknown>[] };
    expect(model.products).toEqual([
      expect.objectContaining({
        slug,
        price: "₹1,499",
        was: "₹1,799",
        colours: ["Indigo", "Rust"],
        sizes_in_stock: ["M"],
        can_buy: true,
        sample: expect.stringContaining("not a real Indiekraft product"),
      }),
    ]);
    expect(found.ui).toEqual([expect.objectContaining({ kind: "product", slug, price: 149900, mrp: 179900, inStock: true, isSample: true })]);
    // Prices are whole rupees: under ₹1,000 excludes it.
    const cheap = await run("search_products", { query: `kurta ${key}`, max_price: 1000 });
    expect((cheap.forModel as { products: unknown[] }).products).toEqual([]);
    // No internal ids reach the model.
    expect(JSON.stringify(found.forModel)).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
  });

  it("reports stock by size and colour from live inventory", async () => {
    const inv = await run("get_inventory", { slug });
    expect((inv.forModel as { stock: unknown[] }).stock).toEqual([
      { colour: "Indigo", size: "M", state: "in stock" },
      { colour: "Indigo", size: "L", state: "sold out" },
      { colour: "Rust", size: "M", state: "only 2 left" },
    ]);
    // Stock changes show at once (the catalogue cache is not used for stock).
    await db!.from("inventory").update({ on_hand: 3 }).eq("variant_id", variants["L-Indigo"]);
    const sizes = await run("get_available_sizes", { slug, colour: "indigo" });
    expect(sizes.forModel).toMatchObject({ sizes_in_stock: ["M", "L"], sold_out_sizes: [] });
    await db!.from("inventory").update({ on_hand: 0 }).eq("variant_id", variants["L-Indigo"]);
    await expect(run("get_available_sizes", { slug, colour: "Green" })).rejects.toThrow('is not made in Green. Colours: Indigo, Rust.');
  });

  it("gives details and refuses unknown products with a usable message", async () => {
    const details = await run("get_product_details", { slug });
    expect(details.forModel).toMatchObject({ name: `Stylist Test Kurta ${key}`, url: `/products/${slug}` });
    await expect(run("get_product_details", { slug: "no-such-product" })).rejects.toThrow('There is no product "no-such-product"');
  });

  it("checks tool input before running", () => {
    const search = tool("search_products").input;
    expect(search.safeParse({ max_price: -5 }).success).toBe(false);
    expect(search.safeParse({ query: "x".repeat(101) }).success).toBe(false);
    expect(search.safeParse({ category: "shirts'; drop table products;--" }).success).toBe(false);
    expect(tool("get_product_details").input.safeParse({ slug: "../admin" }).success).toBe(false);
    expect(tool("add_to_cart").input.safeParse({ slug, size: "M", quantity: 99 }).success).toBe(false);
  });

  it("proposes a cart line only for a real, in-stock size and colour, without adding it", async () => {
    await expect(run("add_to_cart", { slug, size: "M" })).rejects.toThrow("Ask the customer which colour: Indigo, Rust.");
    await expect(run("add_to_cart", { slug, size: "L", colour: "Indigo" })).rejects.toThrow("L in Indigo is sold out. In stock: M.");
    await expect(run("add_to_cart", { slug, size: "XXL" })).rejects.toThrow("has no size XXL. Sizes: M, L.");
    await expect(run("add_to_cart", { slug, size: "L", colour: "Rust" })).rejects.toThrow("Size L of");

    const proposal = await run("add_to_cart", { slug, size: "m", colour: "rust", quantity: 5 });
    expect(proposal.forModel).toMatchObject({ not_added_yet: true, size: "M", colour: "Rust", quantity: 2, price_each: "₹1,499" });
    expect(proposal.ui).toEqual([
      expect.objectContaining({ kind: "add", variantId: variants["M-Rust"], quantity: 2, price: 149900, size: "M", colour: "Rust" }),
    ]);
    // Proposing changes nothing in the database.
    const { count } = await db!.from("cart_items").select("*", { count: "exact", head: true }).eq("variant_id", variants["M-Rust"]);
    expect(count).toBe(0);

    // An unpriced product can't be live (the database refuses), so it never reaches the stylist.
    const unpriced = await db!.from("products").update({ price_paise: null }).eq("slug", slug);
    expect(unpriced.error).not.toBeNull();
  });

  it("lists catalogue options and recommendations from the store", async () => {
    const options = (await run("get_catalogue_options", {})).forModel as { categories: { slug: string }[]; sizes: string[] };
    expect(options.categories.length).toBeGreaterThan(0);
    expect(options.sizes).toContain("M");
    const picks = (await run("get_recommendations", { kind: "best_sellers" })).forModel as { products: { can_buy: boolean }[] };
    expect(picks.products.length).toBeGreaterThan(0);
    expect(picks.products.every((p) => p.can_buy)).toBe(true);
    await expect(run("get_collection_products", { slug: "no-such-collection" })).rejects.toThrow("There is no collection");
  });
});
