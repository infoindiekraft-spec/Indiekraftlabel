"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { CATALOGUE_TAG } from "@/database/catalogue";
import {
  CollectionWriteError,
  arrangeCollection,
  createCollection,
  deleteCollection,
  getAdminCollection,
  searchProductsForCollection,
  setCollectionBanner,
  updateCollection,
  type CollectionProduct,
} from "@/database/admin/collections";
import { removeObjects } from "@/database/admin/media";
import { fieldErrors } from "@/features/auth/schemas";
import { AdminForbiddenError, assertRole } from "../guard";
import { checkCampaignUpload } from "../media/check-upload";
import type { AdminFormState } from "../products/actions";
import { idSchema } from "../products/schemas";
import { collectionSchema } from "./schemas";

const GENERIC = "That didn't save. Please try again.";
const FORBIDDEN = "Your account can no longer make this change. Sign in again or ask an admin.";
const MESSAGES: Record<CollectionWriteError["code"], { field?: string; message: string }> = {
  duplicate_slug: { field: "slug", message: "Another collection already uses this web address." },
  reserved_slug: { field: "slug", message: "This web address is used by the store. Choose another." },
  not_found: { message: "This collection no longer exists." },
  forbidden: { message: FORBIDDEN },
  unknown_product: { message: "One of those products no longer exists. Reload the page." },
};

function refusal(e: unknown, context: string): { message: string; field?: string } {
  if (e instanceof AdminForbiddenError) return { message: FORBIDDEN };
  if (e instanceof CollectionWriteError) return MESSAGES[e.code];
  console.error(`[admin collections] ${context}`, e);
  return { message: GENERIC };
}

function refused(e: unknown, context: string): AdminFormState {
  const r = refusal(e, context);
  return r.field ? { status: "error", message: r.message, fields: { [r.field]: r.message } } : { status: "error", message: r.message };
}

function changed(id?: string, slug?: string) {
  updateTag(CATALOGUE_TAG);
  revalidatePath("/admin/collections");
  if (id) revalidatePath(`/admin/collections/${id}`);
  if (slug) revalidatePath(`/collections/${slug}`);
}

const text = (form: FormData, key: string) => {
  const v = form.get(key);
  return typeof v === "string" ? v : "";
};

/** Banner files live under campaigns/; seeded placeholders are served by the app and are never removed. */
const ownFile = (path: string | null) => (path && path.startsWith("campaigns/") ? [path] : []);

export async function saveCollection(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const id = text(form, "id");
  if (id && !idSchema.safeParse(id).success) return { status: "error", message: GENERIC };
  const parsed = collectionSchema.safeParse({
    name: text(form, "name"),
    slug: text(form, "slug"),
    description: text(form, "description"),
    is_visible: form.get("is_visible") === "on",
    sort_order: text(form, "sort_order"),
    seo_title: text(form, "seo_title"),
    seo_description: text(form, "seo_description"),
  });
  if (!parsed.success) return { status: "error", message: "Check the highlighted fields.", fields: fieldErrors(parsed.error) };
  let createdId: string | null = null;
  try {
    await assertRole("staff");
    if (id) await updateCollection(id, parsed.data);
    else createdId = await createCollection(parsed.data);
  } catch (e) {
    return refused(e, "save");
  }
  changed(id || createdId || undefined, parsed.data.slug);
  if (createdId) redirect(`/admin/collections/${createdId}?created=1`);
  return { status: "saved", message: "Collection saved." };
}

export async function removeCollection(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const id = idSchema.safeParse(text(form, "id"));
  if (!id.success) return { status: "error", message: GENERIC };
  try {
    await assertRole("staff");
    const banner = await deleteCollection(id.data);
    await removeObjects(ownFile(banner));
  } catch (e) {
    return refused(e, "delete");
  }
  changed();
  redirect("/admin/collections?deleted=1");
}

export type CollectionResult =
  | { ok: true; message: string; products: CollectionProduct[]; banner: string | null }
  | { ok: false; message: string };

async function current(id: string, message: string): Promise<CollectionResult> {
  const collection = await getAdminCollection(id);
  if (!collection) return { ok: false, message: MESSAGES.not_found.message };
  changed(id, collection.slug);
  return { ok: true, message, products: collection.products, banner: collection.banner_path };
}

/** Sets the collection's products, in order (adding, removing and reordering all use this). */
export async function setCollectionProducts(collectionId: string, productIds: string[], message: string): Promise<CollectionResult> {
  const id = idSchema.safeParse(collectionId);
  const ids = z.array(idSchema).max(500).safeParse(productIds);
  if (!id.success || !ids.success) return { ok: false, message: GENERIC };
  try {
    await assertRole("staff");
    await arrangeCollection(id.data, ids.data);
  } catch (e) {
    return { ok: false, message: refusal(e, "arrange").message };
  }
  return current(id.data, z.string().max(120).catch("Saved.").parse(message));
}

export async function findProducts(query: string) {
  try {
    await assertRole("staff");
    return await searchProductsForCollection(z.string().max(80).catch("").parse(query));
  } catch (e) {
    console.error("[admin collections] search", e);
    return [];
  }
}

export async function attachBanner(collectionId: string, path: string): Promise<CollectionResult> {
  const id = idSchema.safeParse(collectionId);
  if (!id.success || typeof path !== "string") return { ok: false, message: GENERIC };
  try {
    await assertRole("staff");
    const checked = await checkCampaignUpload(path);
    if (!checked.ok) return { ok: false, message: checked.problem };
    let old: string | null;
    try {
      old = await setCollectionBanner(id.data, path);
    } catch (e) {
      await removeObjects([path]);
      throw e;
    }
    await removeObjects(ownFile(old));
  } catch (e) {
    return { ok: false, message: refusal(e, "banner").message };
  }
  return current(id.data, "Banner saved.");
}

export async function removeBanner(collectionId: string): Promise<CollectionResult> {
  const id = idSchema.safeParse(collectionId);
  if (!id.success) return { ok: false, message: GENERIC };
  try {
    await assertRole("staff");
    const old = await setCollectionBanner(id.data, null);
    await removeObjects(ownFile(old));
  } catch (e) {
    return { ok: false, message: refusal(e, "banner remove").message };
  }
  return current(id.data, "Banner removed.");
}
