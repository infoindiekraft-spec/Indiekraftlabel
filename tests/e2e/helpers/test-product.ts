import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/** Creates an isolated, active test product (so parallel tests never share stock or prices). */
export async function createTestProduct(
  admin: SupabaseClient<Database>,
  opts: { price: number; stock: Record<string, number>; colour?: string },
) {
  const key = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const slug = `e2e-test-product-${key}`;
  const { data: product, error } = await admin
    .from("products")
    .insert({ name: `E2E Test Product ${key}`, slug, sku: `E2E-${key}`, price_paise: opts.price, status: "active", is_sample: true })
    .select("id")
    .single();
  if (error) throw error;
  const colour = opts.colour ?? "Black";
  const variants: Record<string, string> = {};
  let order = 0;
  for (const [size, onHand] of Object.entries(opts.stock)) {
    const { data: v, error: ve } = await admin
      .from("product_variants")
      .insert({ product_id: product.id, sku: `E2E-${key}-${size}`, size, colour, colour_hex: "#1B1B1B", sort_order: order++ })
      .select("id")
      .single();
    if (ve) throw ve;
    const { error: ie } = await admin.from("inventory").update({ on_hand: onHand }).eq("variant_id", v.id);
    if (ie) throw ie;
    variants[size] = v.id;
  }
  return {
    id: product.id,
    slug,
    variants,
    setPrice: async (price: number) => {
      const { error: e } = await admin.from("products").update({ price_paise: price }).eq("id", product.id);
      if (e) throw e;
    },
    setStock: async (size: string, onHand: number) => {
      const { error: e } = await admin.from("inventory").update({ on_hand: onHand }).eq("variant_id", variants[size]);
      if (e) throw e;
    },
    remove: async () => {
      await admin.from("products").delete().eq("id", product.id);
    },
  };
}
