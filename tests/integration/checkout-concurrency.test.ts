import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/types/database";

/*
 * Overselling guard: many customers try to buy the last units at the same moment.
 * create_order locks inventory rows, so exactly as many orders succeed as there are units.
 * Runs only against the local stack.
 */
if (!process.env.NEXT_PUBLIC_SUPABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const local = !!url && !!key && ["127.0.0.1", "localhost"].includes(new URL(url).hostname);
const db = local ? createClient<Database>(url!, key!, { auth: { persistSession: false } }) : null;

const suffix = randomUUID().slice(0, 8);
let productId = "";
let variantId = "";

function order(quantity: number) {
  const line = 100000 * quantity;
  return db!.rpc("create_order", {
    p_checkout_token: randomUUID(),
    p_user_id: null as unknown as string,
    p_email: `race-${suffix}@example.com`,
    p_phone: "9876543210",
    p_shipping_address: { name: "Race" },
    p_items: [{ variant_id: variantId, quantity, unit_price_paise: 100000, discount_paise: 0, tax_paise: 0, gst_rate_bp: 500 }],
    p_subtotal_paise: line,
    p_discount_paise: 0,
    p_shipping_paise: 0,
    p_tax_paise: 0,
    p_total_paise: line,
    p_tax_inclusive: true,
    p_gst_rate_bp: 500,
  });
}

describe.skipIf(!local)("create_order under concurrency", () => {
  beforeAll(async () => {
    const { data: p, error } = await db!
      .from("products")
      .insert({ name: `Race ${suffix}`, slug: `e2e-test-product-race-${suffix}`, sku: `RACE-${suffix}`, price_paise: 100000, status: "active", is_sample: true })
      .select("id")
      .single();
    if (error) throw error;
    productId = p.id;
    const { data: v, error: ve } = await db!
      .from("product_variants")
      .insert({ product_id: productId, sku: `RACE-${suffix}-M`, size: "M", colour: "Black" })
      .select("id")
      .single();
    if (ve) throw ve;
    variantId = v.id;
    await db!.from("inventory").update({ on_hand: 3 }).eq("variant_id", variantId);
  });

  afterAll(async () => {
    if (!db || !productId) return;
    await db.from("orders").delete().eq("email", `race-${suffix}@example.com`);
    await db.from("products").delete().eq("id", productId);
  });

  it("never reserves more than the stock on hand", async () => {
    const results = await Promise.all(Array.from({ length: 12 }, () => order(1)));
    const succeeded = results.filter((r) => !r.error);
    const refused = results.filter((r) => r.error);
    expect(succeeded).toHaveLength(3);
    expect(refused.every((r) => r.error?.message === "insufficient_stock")).toBe(true);
    const { data } = await db!.from("inventory").select("on_hand, reserved").eq("variant_id", variantId).single();
    expect(data).toEqual({ on_hand: 3, reserved: 3 });
  });
});
