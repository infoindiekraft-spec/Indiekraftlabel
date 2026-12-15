"use server";

import { revalidatePath, updateTag } from "next/cache";
import { deleteContent, getSavedContent, mediaStillUsed, saveContent } from "@/database/admin/content";
import { removeObjects } from "@/database/admin/media";
import { CONTENT_TAG } from "@/database/content";
import { CONTENT_BLOCKS, contentImagePaths, isContentKey } from "@/features/content/schema";
import type { Json } from "@/types/database";
import { AdminForbiddenError, assertRole } from "../guard";
import { checkCampaignUpload } from "../media/check-upload";
import type { AdminFormState } from "../products/actions";

const GENERIC = "That didn't work. Please try again.";
const FORBIDDEN = "Only admins can change site content. Sign in again or ask an admin.";

function failed(e: unknown, context: string): AdminFormState {
  if (e instanceof AdminForbiddenError) return { status: "error", message: FORBIDDEN };
  console.error(`[admin content] ${context}`, e);
  return { status: "error", message: GENERIC };
}

/** Deletes photos a block no longer uses, unless other content or a collection still does. */
async function cleanUp(before: unknown, after: unknown) {
  const kept = new Set(contentImagePaths(after));
  const gone = [...new Set(contentImagePaths(before))].filter((p) => !kept.has(p));
  const unused: string[] = [];
  for (const path of gone) if (!(await mediaStillUsed(path))) unused.push(path);
  await removeObjects(unused);
}

/** Saves and publishes a content block (admins only). Field errors are keyed by path ("hero.headline.0" → "headline.0"). */
export async function saveContentBlock(key: string, value: unknown): Promise<AdminFormState> {
  if (!isContentKey(key)) return { status: "error", message: GENERIC };
  const parsed = CONTENT_BLOCKS[key].schema.safeParse(value);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) fields[issue.path.join(".")] ??= issue.message;
    return { status: "error", message: "Check the highlighted fields.", fields };
  }
  try {
    const admin = await assertRole("admin");
    const before = await getSavedContent(key);
    await saveContent(key, parsed.data as NonNullable<Json>, admin.id);
    await cleanUp(before?.data, parsed.data);
  } catch (e) {
    return failed(e, `save ${key}`);
  }
  updateTag(CONTENT_TAG);
  revalidatePath("/admin/content");
  return { status: "saved", message: `${CONTENT_BLOCKS[key].label} saved. The store shows it now.` };
}

/** Goes back to the placeholder: deletes the saved block (admins only). */
export async function resetContentBlock(key: string): Promise<AdminFormState> {
  if (!isContentKey(key)) return { status: "error", message: GENERIC };
  try {
    await assertRole("admin");
    const before = await getSavedContent(key);
    await deleteContent(key);
    await cleanUp(before?.data, null);
  } catch (e) {
    return failed(e, `reset ${key}`);
  }
  updateTag(CONTENT_TAG);
  revalidatePath("/admin/content");
  return { status: "saved", message: `${CONTENT_BLOCKS[key].label} is back to the placeholder.` };
}

/** Checks a freshly uploaded content photo and returns its size. */
export async function checkContentImage(path: string): Promise<{ ok: true; width: number; height: number } | { ok: false; message: string }> {
  try {
    await assertRole("admin");
  } catch {
    return { ok: false, message: FORBIDDEN };
  }
  try {
    const checked = await checkCampaignUpload(path);
    return checked.ok ? { ok: true, ...checked.size } : { ok: false, message: checked.problem };
  } catch (e) {
    console.error("[admin content] image check", e);
    return { ok: false, message: GENERIC };
  }
}
