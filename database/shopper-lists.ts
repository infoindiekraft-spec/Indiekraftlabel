import "server-only";
import { getServerSupabase } from "@/lib/supabase/server";

/*
 * Wishlist and recently viewed for signed-in customers. Runs as the customer
 * (anon key + session) so RLS keeps every row to its owner; products are matched by
 * slug through RLS too, so only published products can be saved.
 */

export const WISHLIST_LIMIT = 100;
export const RECENT_LIMIT = 24;

async function client() {
  const db = await getServerSupabase();
  if (!db) throw new Error("Supabase is not configured");
  return db;
}

function fail(context: string, error: { message: string; code?: string }): never {
  throw new Error(`lists ${context}: ${error.code ?? ""} ${error.message}`.trim());
}

async function productIds(slugs: string[]): Promise<Map<string, string>> {
  if (!slugs.length) return new Map();
  const { data, error } = await (await client()).from("products").select("id, slug").in("slug", slugs);
  if (error) fail("product ids", error);
  return new Map(data.map((p) => [p.slug, p.id]));
}

async function wishlistId(userId: string): Promise<string> {
  const db = await client();
  const { error } = await db.from("wishlists").upsert({ user_id: userId }, { onConflict: "user_id", ignoreDuplicates: true });
  if (error) fail("wishlist create", error);
  const { data, error: e2 } = await db.from("wishlists").select("id").eq("user_id", userId).single();
  if (e2) fail("wishlist id", e2);
  return data.id;
}

export async function wishlistSlugs(userId: string): Promise<string[]> {
  const db = await client();
  const { data, error } = await db
    .from("wishlist_items")
    .select("created_at, products (slug), wishlists!inner (user_id)")
    .eq("wishlists.user_id", userId)
    .order("created_at", { ascending: false })
    .limit(WISHLIST_LIMIT);
  if (error) fail("wishlist", error);
  return data.flatMap((r) => (r.products ? [r.products.slug] : []));
}

export async function addToWishlist(userId: string, slugs: string[]): Promise<void> {
  const ids = await productIds(slugs);
  if (!ids.size) return;
  const listId = await wishlistId(userId);
  const current = await wishlistSlugs(userId);
  const room = WISHLIST_LIMIT - current.length;
  const fresh = [...ids].filter(([slug]) => !current.includes(slug)).slice(0, Math.max(room, 0));
  if (!fresh.length) return;
  const { error } = await (await client())
    .from("wishlist_items")
    .upsert(
      fresh.map(([, id]) => ({ wishlist_id: listId, product_id: id })),
      { onConflict: "wishlist_id,product_id", ignoreDuplicates: true },
    );
  if (error) fail("wishlist add", error);
}

export async function removeFromWishlist(userId: string, slug: string): Promise<void> {
  const id = (await productIds([slug])).get(slug);
  if (!id) return;
  const listId = await wishlistId(userId);
  const { error } = await (await client()).from("wishlist_items").delete().eq("wishlist_id", listId).eq("product_id", id);
  if (error) fail("wishlist remove", error);
}

export async function recentSlugs(userId: string, limit = 12): Promise<string[]> {
  const { data, error } = await (await client())
    .from("recently_viewed_products")
    .select("viewed_at, products (slug)")
    .eq("user_id", userId)
    .order("viewed_at", { ascending: false })
    .limit(limit);
  if (error) fail("recent", error);
  return data.flatMap((r) => (r.products ? [r.products.slug] : []));
}

/** Records views (newest first in `slugs`) and keeps only the latest RECENT_LIMIT. */
export async function recordViews(userId: string, slugs: string[]): Promise<void> {
  const ids = await productIds(slugs);
  if (!ids.size) return;
  const db = await client();
  const now = Date.now();
  const rows = slugs.flatMap((slug, i) => {
    const id = ids.get(slug);
    // Keep the given order: earlier in the list = more recent.
    return id ? [{ user_id: userId, product_id: id, viewed_at: new Date(now - i * 1000).toISOString() }] : [];
  });
  const { error } = await db.from("recently_viewed_products").upsert(rows, { onConflict: "user_id,product_id" });
  if (error) fail("recent record", error);
  const { data: old, error: e2 } = await db
    .from("recently_viewed_products")
    .select("product_id")
    .eq("user_id", userId)
    .order("viewed_at", { ascending: false })
    .range(RECENT_LIMIT, RECENT_LIMIT + 50);
  if (e2) fail("recent trim", e2);
  if (old.length) {
    const { error: e3 } = await db
      .from("recently_viewed_products")
      .delete()
      .eq("user_id", userId)
      .in("product_id", old.map((r) => r.product_id));
    if (e3) fail("recent trim delete", e3);
  }
}
