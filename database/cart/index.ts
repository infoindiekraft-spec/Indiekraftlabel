import "server-only";
import { isSupabaseConfigured } from "@/lib/env.public";
import { mediaUrl } from "@/lib/media";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { SAMPLE_PRODUCTS } from "@/database/catalogue/sample-data";
import type { CartItemRef, CartVariantDetails, CartVariantOption } from "@/types/cart";

/*
 * Cart persistence. With Supabase: `carts` / `cart_items` via the service role (guest carts
 * have no auth user, so RLS cannot identify them); callers resolve the owner first. Without
 * Supabase (sample mode) the cart lives in a cookie, handled in features/cart/session.ts.
 * Either way, prices always come from variantDetails(), never from the client.
 */

export type CartOwner = { userId: string } | { guestTokenHash: string };

function db() {
  return getAdminSupabase();
}

function fail(context: string, error: { message: string; code?: string }): never {
  throw new Error(`cart ${context}: ${error.code ?? ""} ${error.message}`.trim());
}

export async function findCartId(owner: CartOwner): Promise<string | null> {
  const q = db().from("carts").select("id");
  const { data, error } = await ("userId" in owner
    ? q.eq("user_id", owner.userId)
    : q.eq("guest_token_hash", owner.guestTokenHash)
  ).maybeSingle();
  if (error) fail("find", error);
  return data?.id ?? null;
}

export async function ensureCartId(owner: CartOwner): Promise<string> {
  const existing = await findCartId(owner);
  if (existing) return existing;
  const { error } =
    "userId" in owner
      ? await db().from("carts").upsert({ user_id: owner.userId }, { onConflict: "user_id", ignoreDuplicates: true })
      : await db()
          .from("carts")
          .upsert({ guest_token_hash: owner.guestTokenHash }, { onConflict: "guest_token_hash", ignoreDuplicates: true });
  if (error) fail("create", error);
  const id = await findCartId(owner);
  if (!id) throw new Error("cart create: row not found after insert");
  return id;
}

export async function listItems(cartId: string): Promise<CartItemRef[]> {
  const { data, error } = await db()
    .from("cart_items")
    .select("variant_id, quantity")
    .eq("cart_id", cartId)
    .order("created_at");
  if (error) fail("items", error);
  return data.map((r) => ({ variantId: r.variant_id, quantity: r.quantity }));
}

export async function addItem(cartId: string, variantId: string, quantity: number): Promise<void> {
  const { error } = await db().rpc("cart_add_item", { p_cart_id: cartId, p_variant_id: variantId, p_quantity: quantity });
  if (error) fail("add", error);
}

export async function setItemQuantity(cartId: string, variantId: string, quantity: number): Promise<void> {
  const { error } = await db()
    .from("cart_items")
    .update({ quantity })
    .eq("cart_id", cartId)
    .eq("variant_id", variantId);
  if (error) fail("set quantity", error);
}

export async function removeItem(cartId: string, variantId: string): Promise<void> {
  const { error } = await db().from("cart_items").delete().eq("cart_id", cartId).eq("variant_id", variantId);
  if (error) fail("remove", error);
}

export async function mergeCarts(fromCartId: string, toCartId: string): Promise<void> {
  const { error } = await db().rpc("merge_carts", { p_from: fromCartId, p_to: toCartId });
  if (error) fail("merge", error);
}

// Variant details ----------------------------------------------------------

export type VariantFacts = { details: Map<string, CartVariantDetails>; options: Map<string, CartVariantOption[]> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function variantFacts(variantIds: string[]): Promise<VariantFacts> {
  const ids = [...new Set(variantIds)];
  return isSupabaseConfigured() ? databaseFacts(ids.filter((id) => UUID.test(id))) : sampleFacts(ids);
}

async function databaseFacts(ids: string[]): Promise<VariantFacts> {
  const details = new Map<string, CartVariantDetails>();
  const options = new Map<string, CartVariantOption[]>();
  if (!ids.length) return { details, options };
  const { data, error } = await db().rpc("cart_variant_details", { p_variant_ids: ids });
  if (error) fail("variant details", error);
  for (const r of data) {
    details.set(r.variant_id, {
      variantId: r.variant_id,
      productId: r.product_id,
      productSlug: r.product_slug,
      name: r.product_name,
      size: r.size,
      colour: r.colour,
      unitPrice: r.unit_price_paise,
      mrp: r.mrp_paise,
      available: r.available,
      image: r.image_path ? { src: mediaUrl(r.image_path), alt: r.image_alt ?? r.product_name } : null,
      isSample: r.is_sample,
    });
  }
  const productIds = [...new Set(data.map((r) => r.product_id))];
  if (productIds.length) {
    const [variants, stock] = await Promise.all([
      db()
        .from("product_variants")
        .select("id, product_id, size, colour, sort_order")
        .in("product_id", productIds)
        .eq("is_active", true)
        .order("sort_order"),
      db().rpc("get_variant_availability", { p_product_ids: productIds }),
    ]);
    if (variants.error) fail("variant options", variants.error);
    if (stock.error) fail("variant stock", stock.error);
    const available = new Map(stock.data.map((s) => [s.variant_id, s.available]));
    for (const v of variants.data) {
      const list = options.get(v.product_id) ?? [];
      list.push({ variantId: v.id, size: v.size, colour: v.colour, available: available.get(v.id) ?? 0 });
      options.set(v.product_id, list);
    }
  }
  return { details, options };
}

function sampleFacts(ids: string[]): VariantFacts {
  const details = new Map<string, CartVariantDetails>();
  const options = new Map<string, CartVariantOption[]>();
  const wanted = new Set(ids);
  for (const p of SAMPLE_PRODUCTS) {
    for (const v of p.variants) {
      if (!wanted.has(v.id)) continue;
      const image = p.images.find((i) => i.colour === v.colour) ?? p.images[0];
      details.set(v.id, {
        variantId: v.id,
        productId: p.id,
        productSlug: p.slug,
        name: p.name,
        size: v.size,
        colour: v.colour,
        unitPrice: p.price === null ? null : (v.priceOverride ?? p.price),
        mrp: p.mrp,
        available: v.available,
        image: image ? { src: image.src, alt: image.alt } : null,
        isSample: true,
      });
      options.set(
        p.id,
        p.variants.map((o) => ({ variantId: o.id, size: o.size, colour: o.colour, available: o.available })),
      );
    }
  }
  return { details, options };
}

export async function getCartCoupon(cartId: string): Promise<string | null> {
  const { data, error } = await db().from("carts").select("coupon_code").eq("id", cartId).single();
  if (error) fail("coupon", error);
  return data.coupon_code;
}

export async function setCartCoupon(cartId: string, code: string | null): Promise<void> {
  const { error } = await db().from("carts").update({ coupon_code: code }).eq("id", cartId);
  if (error) fail("set coupon", error);
}

/** Empties a cart after its order is paid (items and coupon). */
export async function clearCart(cartId: string): Promise<void> {
  const { error } = await db().from("cart_items").delete().eq("cart_id", cartId);
  if (error) fail("clear", error);
  await setCartCoupon(cartId, null);
}
