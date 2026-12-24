#!/usr/bin/env node
/*
 * One-time import of the owner's product photos (Google Drive, December 2026) into the hosted
 * store. Runs in the Vercel production build, after the migrations and before `next build`, so
 * the new product pages are built in the same deploy. It uses the Supabase keys Vercel already
 * holds; nothing is read from or written to the repository at run time.
 *
 * Safe to run again: a product whose slug already exists is skipped entirely, so edits made in
 * the admin afterwards are never overwritten. Delete scripts/drive-import and this script once
 * the import is confirmed; nothing else depends on them.
 *
 * Prices: the MRP printed on the owner's hang tags (kids' shirt 999, kurta pyjama 1999, kurta
 * jacket pant 2499, inclusive of taxes) is used as both MRP and price; the co-ord sets are 1499
 * (owner, 2026-12-17). A product imported earlier without a price gets it filled in and is
 * published; a product that already has a price is never touched. Every product starts with
 * zero stock: it is listed but cannot be bought until the owner sets stock in Admin > Inventory.
 *
 * Every imported product is filed under a kids' category (shirts, kurta pyjama sets, 3-piece kurta sets, co-ord sets) if it
 * has none yet, and added to the "Kids" collection that the site menu links to.
 */
import { readFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const DIR = join(dirname(fileURLToPath(import.meta.url)), "drive-import");
const BUCKET = "product-media";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

if (process.env.VERCEL_ENV !== "production" && !process.argv.includes("--local")) {
  console.log("[drive-import] Skipped: only runs on production deploys.");
  process.exit(0);
}
if (!url || !key) {
  console.log("[drive-import] Skipped: Supabase URL or server key not set.");
  process.exit(0);
}

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const products = JSON.parse(await readFile(join(DIR, "products.json"), "utf8"));

const CATEGORIES = [
  { prefix: "IK-KIDS-SH-", name: "Kids' shirts", slug: "kids-shirts", sort_order: 10 },
  { prefix: "IK-KIDS-KP-", name: "Kids' kurta pyjama sets", slug: "kids-kurta-sets", sort_order: 11 },
  { prefix: "IK-KIDS-K3-", name: "Kids' 3-piece kurta sets", slug: "kids-3-piece-kurta-sets", sort_order: 12 },
  { prefix: "IK-KIDS-CO-", name: "Kids' co-ord sets", slug: "kids-co-ord-sets", sort_order: 13 },
];
/** Pieces in stock of each newly imported design (owner, 2026-12-24). Later changes are made in Admin. */
const OPENING_STOCK = 3;
const KIDS_COLLECTION = {
  name: "Kids",
  slug: "kids",
  description: "Printed cotton shirts, kurta sets and co-ords for kids, made for everyday comfort and festive days alike.",
};

/** Returns the id of the row with this slug, creating it first if it does not exist. */
async function ensureBySlug(table, values) {
  const { data: found, error: findError } = await db.from(table).select("id").eq("slug", values.slug).maybeSingle();
  if (findError) throw findError;
  if (found) return found.id;
  const { data: made, error: insertError } = await db.from(table).insert(values).select("id").single();
  if (insertError) throw insertError;
  return made.id;
}

/** Fills in a price only where none was set, then publishes; admin edits are never overwritten. */
async function backfillPrice(id, p) {
  if (p.mrpRupees == null) return false;
  const { data, error } = await db
    .from("products")
    .update({ mrp_paise: p.mrpRupees * 100, price_paise: p.mrpRupees * 100, status: "active" })
    .eq("id", id)
    .is("price_paise", null)
    .eq("status", "draft")
    .select("id");
  if (error) throw error;
  return data.length > 0;
}

/** Files the product under its kids' category (only if it has none) and in the Kids collection. */
async function fileProduct(id, p, kidsCollectionId, sortOrder) {
  const category = CATEGORIES.find((c) => p.sku.startsWith(c.prefix));
  if (category) {
    const { error } = await db.from("products").update({ category_id: categoryIds.get(category.slug) }).eq("id", id).is("category_id", null);
    if (error) throw error;
  }
  const { error } = await db
    .from("collection_products")
    .upsert({ collection_id: kidsCollectionId, product_id: id, sort_order: sortOrder }, { onConflict: "collection_id,product_id", ignoreDuplicates: true });
  if (error) throw error;
}

const categoryIds = new Map();
let kidsCollectionId;
try {
  for (const c of CATEGORIES) {
    if (!categoryIds.has(c.slug)) categoryIds.set(c.slug, await ensureBySlug("categories", { name: c.name, slug: c.slug, sort_order: c.sort_order }));
  }
  kidsCollectionId = await ensureBySlug("collections", KIDS_COLLECTION);
} catch (error) {
  // Never fail the deploy over this; the next deploy retries.
  console.log(`[drive-import] FAILED setting up kids' categories and collection: ${error?.message ?? error}`);
  process.exit(0);
}

let created = 0;
let skipped = 0;
let priced = 0;
const failures = [];

for (const p of products) {
  try {
    const { data: existing, error: findError } = await db.from("products").select("id").eq("slug", p.slug).maybeSingle();
    if (findError) throw findError;
    if (existing) {
      skipped++;
      if (await backfillPrice(existing.id, p)) priced++;
      await fileProduct(existing.id, p, kidsCollectionId, products.indexOf(p));
      continue;
    }

    const paise = p.mrpRupees == null ? null : p.mrpRupees * 100;
    const { data: row, error: insertError } = await db
      .from("products")
      .insert({
        name: p.name,
        slug: p.slug,
        sku: p.sku,
        description: p.description,
        care: p.care,
        tags: p.tags,
        mrp_paise: paise,
        price_paise: paise,
        is_new_arrival: true,
        status: paise == null ? "draft" : "active",
      })
      .select("id")
      .single();
    if (insertError) throw insertError;

    try {
      const { data: variant, error: variantError } = await db
        .from("product_variants")
        .insert({ product_id: row.id, sku: `${p.sku}-${p.size}`, size: p.size, colour: p.colour })
        .select("id")
        .single();
      if (variantError) throw variantError;
      const { error: stockError } = await db.from("inventory").update({ on_hand: OPENING_STOCK }).eq("variant_id", variant.id);
      if (stockError) throw stockError;

      for (const [i, photo] of p.photos.entries()) {
        const path = `products/${row.id}/${randomBytes(12).toString("hex")}.jpg`;
        const bytes = await readFile(join(DIR, "photos", photo.file));
        const { error: uploadError } = await db.storage.from(BUCKET).upload(path, bytes, { contentType: "image/jpeg", upsert: false });
        if (uploadError) throw uploadError;
        const { error: imageError } = await db.from("product_images").insert({
          product_id: row.id,
          storage_path: path,
          alt: photo.alt,
          width: photo.width,
          height: photo.height,
          sort_order: i,
          is_primary: i === 0,
        });
        if (imageError) throw imageError;
      }
    } catch (error) {
      // Leave nothing half-made: the next deploy retries this product from scratch.
      await db.from("products").delete().eq("id", row.id);
      throw error;
    }
    await fileProduct(row.id, p, kidsCollectionId, products.indexOf(p));
    created++;
  } catch (error) {
    failures.push(`${p.slug}: ${error?.message ?? error}`);
  }
}

/** Primary photo path of the product with this SKU, or null. */
async function coverOf(sku) {
  const { data } = await db.from("product_images").select("storage_path, products!inner(sku)").eq("products.sku", sku).eq("is_primary", true).maybeSingle();
  return data?.storage_path ?? null;
}

// Cover photos for the Kids collection and the kids' categories, only where none is set yet.
try {
  const banner = await coverOf("IK-KIDS-KP-01");
  if (banner) await db.from("collections").update({ banner_path: banner }).eq("id", kidsCollectionId).is("banner_path", null);
  for (const [slug, sku] of [["kids-shirts", "IK-KIDS-SH-01"], ["kids-kurta-sets", "IK-KIDS-KP-01"], ["kids-3-piece-kurta-sets", "IK-KIDS-K3-01"], ["kids-co-ord-sets", "IK-KIDS-CO-01"]]) {
    const path = await coverOf(sku);
    if (path) await db.from("categories").update({ image_path: path }).eq("slug", slug).is("image_path", null);
  }
} catch (error) {
  console.log(`[drive-import] Cover photos not set: ${error?.message ?? error}`);
}

console.log(
  `[drive-import] ${created} created, ${skipped} already present (${priced} newly priced), ${failures.length} failed (of ${products.length}).`,
);
for (const f of failures) console.log(`[drive-import] FAILED ${f}`);
// A failed photo import must not take the store offline: the build carries on and the next deploy retries.
process.exit(0);
