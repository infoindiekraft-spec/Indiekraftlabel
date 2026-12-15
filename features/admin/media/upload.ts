"use client";

import { IMAGE_LIMITS, IMAGE_PROBLEM_TEXT, imageProblem, sniffImage } from "@/lib/image-sniff";
import { MEDIA_BUCKET } from "@/lib/media";
import { getBrowserSupabase } from "@/lib/supabase/browser";

export const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp,image/avif";

/**
 * Checks an image in the browser (real type, size, pixels), then puts it in Storage under
 * `folder` with the staff member's own session. The server checks the stored bytes again
 * before using it. Returns the stored path.
 */
export async function uploadImage(folder: "campaigns" | `products/${string}`, file: File): Promise<{ path: string } | { error: string }> {
  if (file.size > IMAGE_LIMITS.maxBytes) return { error: IMAGE_PROBLEM_TEXT.too_large };
  const image = sniffImage(new Uint8Array(await file.arrayBuffer()));
  const problem = imageProblem(file.size, image);
  if (problem || !image) return { error: IMAGE_PROBLEM_TEXT[problem ?? "not_image"] };
  const db = getBrowserSupabase();
  if (!db) return { error: "Photo storage isn't connected yet." };
  const path = `${folder}/${crypto.randomUUID().replaceAll("-", "")}.${image.ext}`;
  const { error } = await db.storage.from(MEDIA_BUCKET).upload(path, file, { contentType: image.type, cacheControl: "31536000", upsert: false });
  if (error) return { error: "The upload didn't go through. Check your connection and try again." };
  return { path };
}
