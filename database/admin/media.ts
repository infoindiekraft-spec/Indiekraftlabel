import "server-only";
import { MEDIA_BUCKET } from "@/lib/media";
import { getServerSupabase } from "@/lib/supabase/server";

/*
 * Product photos: storage objects plus product_images rows. Runs as the signed-in staff member
 * (Storage and RLS policies both apply); photo changes are audited by a trigger.
 */

export const MAX_PHOTOS_PER_PRODUCT = 24;
export const PRODUCT_MEDIA_PATH = /^products\/([0-9a-f-]{36})\/[A-Za-z0-9_-]{8,64}\.(jpg|png|webp|avif)$/;

export class MediaError extends Error {
  constructor(readonly code: "not_found" | "too_many" | "forbidden" | "order_mismatch") {
    super(code);
  }
}

async function client() {
  const db = await getServerSupabase();
  if (!db) throw new Error("Supabase is not configured");
  return db;
}

function fail(context: string, error: { message: string; code?: string }): never {
  if (error.code === "P0001" && /^(forbidden|not_found|order_mismatch)$/.test(error.message)) throw new MediaError(error.message as MediaError["code"]);
  throw new Error(`media ${context}: ${error.code ?? ""} ${error.message}`.trim());
}

export async function listProductImages(productId: string) {
  const db = await client();
  const { data, error } = await db
    .from("product_images")
    .select("id, storage_path, alt, colour, width, height, sort_order, is_primary")
    .eq("product_id", productId)
    // Same order as the store: main photo first.
    .order("is_primary", { ascending: false })
    .order("sort_order")
    .order("created_at");
  if (error) fail("list", error);
  return data;
}

export type AdminImage = Awaited<ReturnType<typeof listProductImages>>[number];

/** The stored file's bytes (staff read access). */
export async function downloadObject(path: string): Promise<Uint8Array | null> {
  const db = await client();
  const { data, error } = await db.storage.from(MEDIA_BUCKET).download(path);
  if (error || !data) return null;
  return new Uint8Array(await data.arrayBuffer());
}

export async function removeObjects(paths: string[]): Promise<void> {
  if (!paths.length) return;
  const db = await client();
  const { error } = await db.storage.from(MEDIA_BUCKET).remove(paths);
  if (error) console.error("[media] could not remove", paths.length, "files:", error.message);
}

export async function attachImage(productId: string, path: string, size: { width: number; height: number }, alt: string) {
  const db = await client();
  const existing = await listProductImages(productId);
  if (existing.length >= MAX_PHOTOS_PER_PRODUCT) throw new MediaError("too_many");
  const { data, error } = await db
    .from("product_images")
    .insert({
      product_id: productId,
      storage_path: path,
      alt,
      width: size.width,
      height: size.height,
      sort_order: existing.length ? Math.max(...existing.map((i) => i.sort_order)) + 1 : 0,
      is_primary: !existing.some((i) => i.is_primary),
    })
    .select("id")
    .single();
  if (error) fail("attach", error);
  return data.id;
}

/** Points a photo at a new file; returns the old file's path so it can be removed. */
export async function replaceImageFile(productId: string, imageId: string, path: string, size: { width: number; height: number }): Promise<string> {
  const db = await client();
  const { data: old, error: readError } = await db.from("product_images").select("storage_path").eq("id", imageId).eq("product_id", productId).maybeSingle();
  if (readError) fail("replace read", readError);
  if (!old) throw new MediaError("not_found");
  const { error } = await db.from("product_images").update({ storage_path: path, width: size.width, height: size.height }).eq("id", imageId);
  if (error) fail("replace", error);
  return old.storage_path;
}

export async function updateImageDetails(productId: string, imageId: string, details: { alt: string; colour: string | null }) {
  const db = await client();
  const { data, error } = await db.from("product_images").update(details).eq("id", imageId).eq("product_id", productId).select("id");
  if (error) fail("details", error);
  if (!data.length) throw new MediaError("not_found");
}

/** Deletes a photo; when it was the main photo, the next one becomes main. Returns its file path. */
export async function deleteImage(productId: string, imageId: string): Promise<string> {
  const db = await client();
  const { data, error } = await db.from("product_images").delete().eq("id", imageId).eq("product_id", productId).select("storage_path, is_primary");
  if (error) fail("delete", error);
  if (!data.length) throw new MediaError("not_found");
  if (data[0].is_primary) {
    const [next] = await listProductImages(productId);
    if (next) await setPrimaryImage(next.id);
  }
  return data[0].storage_path;
}

export async function setPrimaryImage(imageId: string) {
  const db = await client();
  const { error } = await db.rpc("admin_set_primary_image", { p_image_id: imageId });
  if (error) fail("primary", error);
}

export async function reorderImages(productId: string, ids: string[]) {
  const db = await client();
  const { error } = await db.rpc("admin_reorder_product_images", { p_product_id: productId, p_image_ids: ids });
  if (error) fail("reorder", error);
}

/** Every stored file of a product (for clean-up when the product is deleted). */
export async function listProductObjects(productId: string): Promise<string[]> {
  const db = await client();
  const { data, error } = await db.storage.from(MEDIA_BUCKET).list(`products/${productId}`, { limit: 1000 });
  if (error) return [];
  return data.map((f) => `products/${productId}/${f.name}`);
}
