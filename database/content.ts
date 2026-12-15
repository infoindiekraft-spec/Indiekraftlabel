import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { CONTENT_BLOCKS, parseContent, type ContentKey, type ContentOf } from "@/features/content/schema";
import { isSupabaseConfigured } from "@/lib/env.public";
import { getPublicSupabase } from "@/lib/supabase/public";

/*
 * Site content for the store: published `site_content` rows, cached for a few minutes and
 * tagged "content" so an admin save shows at once (updateTag). Missing, unpublished or
 * invalid content, and sample mode, use the defaults in features/content/schema.ts.
 */

export const CONTENT_TAG = "content";

export async function getContent<K extends ContentKey>(key: K): Promise<ContentOf<K>> {
  "use cache";
  cacheTag(CONTENT_TAG);
  cacheLife("minutes");
  const fallback = CONTENT_BLOCKS[key].fallback as ContentOf<K>;
  if (!isSupabaseConfigured()) return fallback;
  const db = getPublicSupabase();
  if (!db) return fallback;
  const { data, error } = await db.from("site_content").select("data").eq("key", key).eq("is_published", true).maybeSingle();
  if (error) {
    console.error(`[content] ${key}: ${error.code ?? ""} ${error.message}`);
    return fallback;
  }
  if (!data) return fallback;
  const { value, valid } = parseContent(key, data.data);
  if (!valid) console.error(`[content] ${key}: stored content is invalid; showing the default`);
  return value;
}
