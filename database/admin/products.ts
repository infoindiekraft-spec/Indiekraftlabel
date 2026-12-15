import "server-only";
import { getServerSupabase } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

/*
 * Product administration. Every query runs as the signed-in staff member, so RLS applies;
 * triggers record each change in the audit log.
 */

type Tables = Database["public"]["Tables"];
export type ProductStatus = Database["public"]["Enums"]["product_status"];
export type ProductRow = Tables["products"]["Row"];
export type ProductInput = Pick<
  Tables["products"]["Insert"],
  | "name" | "slug" | "sku" | "description" | "category_id" | "material" | "care" | "tags" | "mrp_paise" | "price_paise"
  | "is_featured" | "is_new_arrival" | "is_best_seller" | "seo_title" | "seo_description"
>;
export type VariantInput = { sku: string; size: string; colour: string; colour_hex: string | null; price_override_paise: number | null; is_active: boolean };

export const ADMIN_PAGE_SIZE = 25;

/** A database refusal the editor can explain: a field already taken, a rule, or a guard. */
export class AdminWriteError extends Error {
  constructor(
    readonly code: "duplicate_slug" | "duplicate_sku" | "duplicate_variant" | "below_reserved" | "price_rule" | "no_price" | "no_variants" | "last_active_variant" | "not_found" | "forbidden" | "has_orders",
  ) {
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
  if (error.code === "23505") {
    if (text.includes("products_slug")) throw new AdminWriteError("duplicate_slug");
    if (text.includes("product_variants_product_id_size_colour")) throw new AdminWriteError("duplicate_variant");
    if (text.includes("sku")) throw new AdminWriteError("duplicate_sku");
  }
  if (error.code === "23514") {
    if (text.includes("inventory_reserved_within_on_hand")) throw new AdminWriteError("below_reserved");
    if (text.includes("products_mrp_not_below_price") || text.includes("products_active_needs_price")) throw new AdminWriteError("price_rule");
  }
  if (error.code === "P0001" && /^(no_price|no_variants|last_active_variant|not_found|forbidden)$/.test(error.message)) {
    throw new AdminWriteError(error.message as AdminWriteError["code"]);
  }
  throw new Error(`admin products ${context}: ${error.code ?? ""} ${error.message}`.trim());
}

export type AdminProductFilters = { q?: string; status?: ProductStatus; categoryId?: string; page?: number };

export async function listAdminProducts({ q, status, categoryId, page = 1 }: AdminProductFilters) {
  const db = await client();
  let query = db
    .from("products")
    .select("id, name, slug, sku, status, price_paise, mrp_paise, is_sample, updated_at, categories (name), product_variants (id, is_active, inventory (on_hand, reserved))", { count: "exact" })
    .order("updated_at", { ascending: false })
    .range((page - 1) * ADMIN_PAGE_SIZE, page * ADMIN_PAGE_SIZE - 1);
  if (status) query = query.eq("status", status);
  if (categoryId) query = query.eq("category_id", categoryId);
  if (q) {
    const term = q.replace(/[%_,()\\]/g, " ").trim();
    if (term) query = query.or(`name.ilike.%${term}%,sku.ilike.%${term}%`);
  }
  const { data, error, count } = await query;
  if (error) fail("list", error);
  return {
    total: count ?? 0,
    products: data.map(({ product_variants, categories, ...p }) => ({
      ...p,
      category: categories?.name ?? null,
      variants: product_variants.length,
      activeVariants: product_variants.filter((v) => v.is_active).length,
      available: product_variants.reduce((n, v) => n + (v.is_active && v.inventory ? Math.max(v.inventory.on_hand - v.inventory.reserved, 0) : 0), 0),
    })),
  };
}

export type AdminProductListItem = Awaited<ReturnType<typeof listAdminProducts>>["products"][number];

export async function getAdminProduct(id: string) {
  const db = await client();
  const { data, error } = await db
    .from("products")
    .select(
      `*, product_variants (id, sku, size, colour, colour_hex, price_override_paise, is_active, sort_order, inventory (on_hand, reserved, low_stock_threshold)),
       product_images (id)`,
    )
    .eq("id", id)
    .maybeSingle();
  if (error) fail("get", error);
  return data;
}

export type AdminProduct = NonNullable<Awaited<ReturnType<typeof getAdminProduct>>>;

export async function listCategoriesForAdmin() {
  const db = await client();
  const { data, error } = await db.from("categories").select("id, name, is_visible").order("sort_order").order("name");
  if (error) fail("categories", error);
  return data;
}

export async function createProduct(input: ProductInput): Promise<string> {
  const db = await client();
  const { data, error } = await db.from("products").insert({ ...input, status: "draft" }).select("id").single();
  if (error) fail("create", error);
  return data.id;
}

export async function updateProduct(id: string, input: ProductInput): Promise<void> {
  const db = await client();
  const { data, error } = await db.from("products").update(input).eq("id", id).select("id");
  if (error) fail("update", error);
  if (!data.length) throw new AdminWriteError("not_found");
}

export async function setProductStatus(id: string, status: ProductStatus): Promise<void> {
  const db = await client();
  const { error } = await db.rpc("admin_set_product_status", { p_product_id: id, p_status: status });
  if (error) fail("status", error);
}

/** Deletes a product that has never been ordered; ordered products are archived instead. */
export async function deleteProduct(id: string): Promise<void> {
  const db = await client();
  const { count, error: countError } = await db.from("order_items").select("id", { count: "exact", head: true }).eq("product_id", id);
  if (countError) fail("delete check", countError);
  if (count) throw new AdminWriteError("has_orders");
  const { data, error } = await db.from("products").delete().eq("id", id).select("id");
  if (error) fail("delete", error);
  if (!data.length) throw new AdminWriteError("not_found");
}

export async function addVariants(productId: string, rows: (VariantInput & { on_hand: number })[]): Promise<void> {
  const db = await client();
  const { data, error } = await db
    .from("product_variants")
    .insert(rows.map((r, i) => ({ sku: r.sku, size: r.size, colour: r.colour, colour_hex: r.colour_hex, price_override_paise: r.price_override_paise, is_active: r.is_active, product_id: productId, sort_order: i })))
    .select("id, sku");
  if (error) fail("add variants", error);
  for (const row of rows) {
    if (row.on_hand <= 0) continue;
    const id = data.find((d) => d.sku === row.sku)?.id;
    if (id) await setStock(id, row.on_hand);
  }
}

export async function updateVariant(productId: string, variantId: string, input: VariantInput, onHand: number): Promise<void> {
  const db = await client();
  const { data, error } = await db.from("product_variants").update(input).eq("id", variantId).eq("product_id", productId).select("id");
  if (error) fail("update variant", error);
  if (!data.length) throw new AdminWriteError("not_found");
  await setStock(variantId, onHand);
}

export async function setStock(variantId: string, onHand: number): Promise<void> {
  const db = await client();
  const { error } = await db.from("inventory").update({ on_hand: onHand }).eq("variant_id", variantId);
  if (error) fail("stock", error);
}

/** Deletes a variant nobody is waiting on (no reserved stock); ordered variants keep their order snapshot. */
export async function deleteVariant(productId: string, variantId: string): Promise<void> {
  const db = await client();
  const { data: inv, error: invError } = await db.from("inventory").select("reserved").eq("variant_id", variantId).maybeSingle();
  if (invError) fail("variant check", invError);
  if (inv && inv.reserved > 0) throw new AdminWriteError("below_reserved");
  const { data, error } = await db.from("product_variants").delete().eq("id", variantId).eq("product_id", productId).select("id");
  if (error) fail("delete variant", error);
  if (!data.length) throw new AdminWriteError("not_found");
}
