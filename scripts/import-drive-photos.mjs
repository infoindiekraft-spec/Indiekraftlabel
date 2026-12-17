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
 * jacket pant 2499, inclusive of taxes) is used as both MRP and price. The co-ord set tags show
 * no price, so those products stay drafts. Every product starts with zero stock: it is listed
 * but cannot be bought until the owner sets stock in Admin > Inventory.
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

let created = 0;
let skipped = 0;
const failures = [];

for (const p of products) {
  try {
    const { data: existing, error: findError } = await db.from("products").select("id").eq("slug", p.slug).maybeSingle();
    if (findError) throw findError;
    if (existing) {
      skipped++;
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
      const { error: variantError } = await db
        .from("product_variants")
        .insert({ product_id: row.id, sku: `${p.sku}-${p.size}`, size: p.size, colour: p.colour });
      if (variantError) throw variantError;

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
    created++;
  } catch (error) {
    failures.push(`${p.slug}: ${error?.message ?? error}`);
  }
}

console.log(`[drive-import] ${created} created, ${skipped} already present, ${failures.length} failed (of ${products.length}).`);
for (const f of failures) console.log(`[drive-import] FAILED ${f}`);
// A failed photo import must not take the store offline: the build carries on and the next deploy retries.
process.exit(0);
