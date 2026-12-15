import "server-only";
import { getServerSupabase } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

/*
 * Collections in the admin. Runs as the signed-in staff member (RLS); triggers and
 * admin_arrange_collection write the audit log.
 */

export type CollectionInput = Pick<
  Database["public"]["Tables"]["collections"]["Insert"],
  "name" | "slug" | "description" | "is_visible" | "sort_order" | "seo_title" | "seo_description"
>;

export class CollectionWriteError extends Error {
  constructor(readonly code: "duplicate_slug" | "reserved_slug" | "not_found" | "forbidden" | "unknown_product") {
    super(code);
  }
}

async function client() {
  const db = await getServerSupabase();
  if (!db) throw new Error("Supabase is not configured");
  return db;
}

function fail(context: string, error: { message: string; code?: string; details?: string }): never {
  const text = `${error.message} ${error.details ?? ""}`;
  if (error.code === "23505" && text.includes("collections_slug")) throw new CollectionWriteError("duplicate_slug");
  if (error.code === "23514" && text.includes("collections_slug")) throw new CollectionWriteError("reserved_slug");
  if (error.code === "P0001" && /^(not_found|forbidden|unknown_product)$/.test(error.message)) {
    throw new CollectionWriteError(error.message as CollectionWriteError["code"]);
  }
  throw new Error(`admin collections ${context}: ${error.code ?? ""} ${error.message}`.trim());
}

export async function listAdminCollections() {
  const db = await client();
  const { data, error } = await db
    .from("collections")
    .select("id, name, slug, is_visible, sort_order, banner_path, is_sample, updated_at, collection_products (count)")
    .order("sort_order")
    .order("name");
  if (error) fail("list", error);
  return data.map(({ collection_products, ...c }) => ({ ...c, products: collection_products[0]?.count ?? 0 }));
}

export type AdminCollectionListItem = Awaited<ReturnType<typeof listAdminCollections>>[number];

export async function getAdminCollection(id: string) {
  const db = await client();
  const { data, error } = await db
    .from("collections")
    .select(
      `*, collection_products (sort_order, products (id, name, sku, status, price_paise, product_images (storage_path, is_primary)))`,
    )
    .eq("id", id)
    .order("sort_order", { referencedTable: "collection_products" })
    .maybeSingle();
  if (error) fail("get", error);
  if (!data) return null;
  const { collection_products, ...collection } = data;
  return {
    ...collection,
    products: collection_products.flatMap(({ products: p }) => {
      if (!p) return [];
      const { product_images, ...rest } = p;
      const main = product_images.find((i) => i.is_primary) ?? product_images[0];
      return [{ ...rest, image: main?.storage_path ?? null }];
    }),
  };
}

export type AdminCollection = NonNullable<Awaited<ReturnType<typeof getAdminCollection>>>;
export type CollectionProduct = AdminCollection["products"][number];

/** Products matching a name or SKU, for adding to a collection (archived products left out). */
export async function searchProductsForCollection(q: string) {
  const term = q.replace(/[%_,()\\]/g, " ").trim();
  if (term.length < 2) return [];
  const db = await client();
  const { data, error } = await db
    .from("products")
    .select("id, name, sku, status, price_paise, product_images (storage_path, is_primary)")
    .neq("status", "archived")
    .or(`name.ilike.%${term}%,sku.ilike.%${term}%`)
    .order("name")
    .limit(12);
  if (error) fail("search", error);
  return data.map(({ product_images, ...p }) => ({
    ...p,
    image: (product_images.find((i) => i.is_primary) ?? product_images[0])?.storage_path ?? null,
  }));
}

export async function createCollection(input: CollectionInput): Promise<string> {
  const db = await client();
  const { data, error } = await db.from("collections").insert(input).select("id").single();
  if (error) fail("create", error);
  return data.id;
}

export async function updateCollection(id: string, input: Partial<CollectionInput>): Promise<{ slug: string }> {
  const db = await client();
  const { data, error } = await db.from("collections").update(input).eq("id", id).select("slug");
  if (error) fail("update", error);
  if (!data.length) throw new CollectionWriteError("not_found");
  return data[0];
}

/** Sets the banner; returns the previous banner's path so its file can be removed. */
export async function setCollectionBanner(id: string, path: string | null): Promise<string | null> {
  const db = await client();
  const { data: old, error: readError } = await db.from("collections").select("banner_path").eq("id", id).maybeSingle();
  if (readError) fail("banner read", readError);
  if (!old) throw new CollectionWriteError("not_found");
  const { error } = await db.from("collections").update({ banner_path: path }).eq("id", id);
  if (error) fail("banner", error);
  return old.banner_path;
}

/** Deletes a collection (its products stay); returns its banner path for clean-up. */
export async function deleteCollection(id: string): Promise<string | null> {
  const db = await client();
  const { data, error } = await db.from("collections").delete().eq("id", id).select("banner_path");
  if (error) fail("delete", error);
  if (!data.length) throw new CollectionWriteError("not_found");
  return data[0].banner_path;
}

export async function arrangeCollection(id: string, productIds: string[]): Promise<void> {
  const db = await client();
  const { error } = await db.rpc("admin_arrange_collection", { p_collection_id: id, p_product_ids: productIds });
  if (error) fail("arrange", error);
}
