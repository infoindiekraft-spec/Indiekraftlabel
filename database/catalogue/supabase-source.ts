import "server-only";
import { sortSizes } from "@/lib/catalogue";
import { mediaUrl } from "@/lib/media";
import { getPublicSupabase } from "@/lib/supabase/public";
import type {
  Category,
  Collection,
  FacetValues,
  Product,
  ProductImage,
  ProductPage,
  ProductQuery,
} from "@/types/catalogue";

/*
 * Catalogue reads from Supabase through the cookie-free anon client. RLS and the
 * catalogue SQL functions only ever expose active products and visible collections.
 */

const PRODUCT_COLUMNS = `
  id, slug, sku, name, description, material, care, tags, price_paise, mrp_paise,
  is_featured, is_new_arrival, is_best_seller, sales_count, created_at, published_at, is_sample,
  categories (slug),
  collection_products (collections (slug)),
  product_images (storage_path, alt, kind, colour, width, height, sort_order, is_primary),
  product_variants (id, sku, size, colour, colour_hex, price_override_paise, is_active, sort_order)
`;

function db() {
  const client = getPublicSupabase();
  if (!client) throw new Error("Supabase is not configured");
  return client;
}

function fail(context: string, error: { message: string; code?: string }): never {
  throw new Error(`catalogue ${context}: ${error.code ?? ""} ${error.message}`.trim());
}

function image(path: string, alt: string, width: number | null, height: number | null, colour?: string | null): ProductImage {
  return { src: mediaUrl(path), alt, width: width ?? 1200, height: height ?? 1500, ...(colour ? { colour } : {}) };
}

async function availability(productIds: string[]): Promise<Map<string, number>> {
  if (!productIds.length) return new Map();
  const { data, error } = await db().rpc("get_variant_availability", { p_product_ids: productIds });
  if (error) fail("availability", error);
  return new Map(data.map((row) => [row.variant_id, row.available]));
}

/** Loads full products by id, in the order given. */
async function productsByIds(ids: string[]): Promise<Product[]> {
  if (!ids.length) return [];
  const [{ data, error }, stock] = await Promise.all([
    db().from("products").select(PRODUCT_COLUMNS).in("id", ids),
    availability(ids),
  ]);
  if (error) fail("products", error);

  const byId = new Map(
    data.map((row): [string, Product] => [
      row.id,
      {
        id: row.id,
        slug: row.slug,
        sku: row.sku,
        name: row.name,
        description: row.description,
        categorySlug: row.categories?.slug ?? "",
        collectionSlugs: row.collection_products.flatMap((cp) => (cp.collections ? [cp.collections.slug] : [])),
        material: row.material ?? undefined,
        care: row.care ?? undefined,
        tags: row.tags,
        price: row.price_paise,
        mrp: row.mrp_paise,
        images: [...row.product_images]
          .filter((m) => m.kind === "image")
          .sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order)
          .map((m) => image(m.storage_path, m.alt, m.width, m.height, m.colour)),
        variants: [...row.product_variants]
          .filter((v) => v.is_active)
          .sort((a, b) => a.sort_order - b.sort_order)
          .map((v) => ({
            id: v.id,
            sku: v.sku,
            size: v.size,
            colour: v.colour,
            colourHex: v.colour_hex ?? "",
            available: stock.get(v.id) ?? 0,
            ...(v.price_override_paise != null ? { priceOverride: v.price_override_paise } : {}),
          })),
        isFeatured: row.is_featured,
        isNewArrival: row.is_new_arrival,
        isBestSeller: row.is_best_seller,
        salesRank: row.sales_count,
        createdAt: (row.published_at ?? row.created_at).slice(0, 10),
        isSample: row.is_sample,
      },
    ]),
  );
  return ids.flatMap((id) => byId.get(id) ?? []);
}

async function searchIds(q: ProductQuery, pageSize: number, page: number) {
  const { data, error } = await db().rpc("search_products", {
    p_collection: q.collection ?? undefined,
    p_categories: q.categories?.length ? q.categories : undefined,
    p_sizes: q.sizes?.length ? q.sizes : undefined,
    p_colours: q.colours?.length ? q.colours : undefined,
    p_min_price: q.minPrice,
    p_max_price: q.maxPrice,
    p_in_stock_only: q.inStockOnly ?? false,
    p_search: q.search || undefined,
    p_flag: q.flag,
    p_sort: q.sort ?? "recommended",
    p_limit: pageSize,
    p_offset: (page - 1) * pageSize,
  });
  if (error) fail("search", error);
  return { ids: data.map((r) => r.id), total: Number(data[0]?.total ?? 0) };
}

export async function listProducts(q: ProductQuery): Promise<ProductPage> {
  const pageSize = Math.min(Math.max(q.pageSize ?? 12, 1), 48);
  const requested = Math.max(q.page ?? 1, 1);
  let result = await searchIds(q, pageSize, requested);
  let page = requested;
  // Past the last page: clamp, like the sample source does.
  if (!result.ids.length && requested > 1) {
    const probe = await searchIds(q, 1, 1);
    page = Math.max(1, Math.ceil(probe.total / pageSize));
    result = probe.total ? await searchIds(q, pageSize, page) : probe;
  }
  return {
    items: await productsByIds(result.ids),
    total: result.total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(result.total / pageSize)),
  };
}

export async function getProductBySlug(slug: string): Promise<Product | null> {
  const { data, error } = await db().from("products").select("id").eq("slug", slug).maybeSingle();
  if (error) fail("product by slug", error);
  return data ? ((await productsByIds([data.id]))[0] ?? null) : null;
}

export async function getProductsBySlugs(slugs: string[]): Promise<Product[]> {
  if (!slugs.length) return [];
  const { data, error } = await db().from("products").select("id, slug").in("slug", slugs);
  if (error) fail("products by slug", error);
  const idBySlug = new Map(data.map((r) => [r.slug, r.id]));
  return productsByIds(slugs.flatMap((s) => idBySlug.get(s) ?? []));
}

export async function listProductSlugs(): Promise<string[]> {
  const { data, error } = await db().from("products").select("slug").order("created_at", { ascending: false });
  if (error) fail("slugs", error);
  return data.map((r) => r.slug);
}

export async function getRelatedProducts(productId: string, limit: number): Promise<Product[]> {
  const { data, error } = await db().rpc("related_products", { p_product_id: productId, p_limit: limit });
  if (error) fail("related", error);
  return productsByIds(data.map((r) => r.id));
}

export async function listCollections(): Promise<Collection[]> {
  const { data, error } = await db()
    .from("collections")
    .select("slug, name, description, banner_path, is_sample")
    .order("sort_order")
    .order("name");
  if (error) fail("collections", error);
  return data.map((c) => ({
    slug: c.slug,
    name: c.name,
    description: c.description,
    isSample: c.is_sample,
    ...(c.banner_path ? { banner: image(c.banner_path, `${c.name} collection banner`, 1600, 1000) } : {}),
  }));
}

export async function getCollectionBySlug(slug: string): Promise<Collection | null> {
  return (await listCollections()).find((c) => c.slug === slug) ?? null;
}

export async function listCategories(): Promise<Category[]> {
  const { data, error } = await db().from("categories").select("slug, name, image_path").order("sort_order").order("name");
  if (error) fail("categories", error);
  return data.map((c) => ({
    slug: c.slug,
    name: c.name,
    ...(c.image_path ? { image: image(c.image_path, `${c.name} category`, 1000, 1250) } : {}),
  }));
}

type FacetJson = {
  categories: { slug: string; name: string }[];
  sizes: string[];
  colours: { name: string; hex: string | null }[];
  priceRange: { min: number; max: number } | null;
};

export async function getFacets(collection?: string): Promise<FacetValues> {
  const { data, error } = await db().rpc("catalogue_facets", { p_collection: collection });
  if (error) fail("facets", error);
  const f = data as unknown as FacetJson;
  return {
    categories: f.categories,
    sizes: sortSizes(f.sizes),
    colours: f.colours.map((c) => ({ name: c.name, hex: c.hex ?? "" })),
    priceRange: f.priceRange,
  };
}

export async function hasSampleProducts(): Promise<boolean> {
  const { count, error } = await db()
    .from("products")
    .select("id", { count: "exact", head: true })
    .eq("is_sample", true);
  if (error) fail("sample check", error);
  return (count ?? 0) > 0;
}
