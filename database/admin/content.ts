import "server-only";
import { getServerSupabase } from "@/lib/supabase/server";
import type { ContentKey } from "@/features/content/schema";
import type { Json } from "@/types/database";

/* Site content for admins: reads and writes run as the signed-in admin (RLS: admin manage). */

async function client() {
  const db = await getServerSupabase();
  if (!db) throw new Error("Supabase is not configured");
  return db;
}

/** Saved blocks with when they changed (blocks never saved use their default). */
export async function listSavedContent() {
  const db = await client();
  const { data, error } = await db.from("site_content").select("key, updated_at");
  if (error) throw new Error(`content list: ${error.code ?? ""} ${error.message}`.trim());
  return new Map(data.map((r) => [r.key, r.updated_at]));
}

export async function getSavedContent(key: ContentKey) {
  const db = await client();
  const { data, error } = await db.from("site_content").select("data, updated_at").eq("key", key).maybeSingle();
  if (error) throw new Error(`content read: ${error.code ?? ""} ${error.message}`.trim());
  return data;
}

export async function saveContent(key: ContentKey, value: NonNullable<Json>, userId: string) {
  const db = await client();
  const { error } = await db.from("site_content").upsert({ key, data: value, is_published: true, updated_by: userId }, { onConflict: "key" });
  if (error) throw new Error(`content save: ${error.code ?? ""} ${error.message}`.trim());
}

export async function deleteContent(key: ContentKey) {
  const db = await client();
  const { error } = await db.from("site_content").delete().eq("key", key);
  if (error) throw new Error(`content delete: ${error.code ?? ""} ${error.message}`.trim());
}

/** Whether a Storage path is still used by any saved content or collection banner. */
export async function mediaStillUsed(path: string): Promise<boolean> {
  const db = await client();
  const [content, collections] = await Promise.all([
    db.from("site_content").select("data"),
    db.from("collections").select("id").eq("banner_path", path).limit(1),
  ]);
  if (content.error || collections.error) return true;
  const needle = JSON.stringify(path);
  return collections.data.length > 0 || content.data.some((r) => JSON.stringify(r.data).includes(needle));
}
