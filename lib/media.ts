import { publicEnv } from "@/lib/env.public";

/** Supabase Storage bucket for product and collection media (created with the admin, P5). */
export const MEDIA_BUCKET = "product-media";

/**
 * Public URL for a stored media path. Paths starting with "/" are files served by the app
 * itself (labelled placeholders in public/placeholders).
 */
export function mediaUrl(path: string): string {
  if (path.startsWith("/")) return path;
  const base = publicEnv.supabaseUrl?.replace(/\/$/, "");
  if (!base) return path;
  return `${base}/storage/v1/object/public/${MEDIA_BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}`;
}
