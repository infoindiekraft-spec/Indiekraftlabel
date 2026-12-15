"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { CATALOGUE_TAG } from "@/database/catalogue";
import {
  MediaError,
  PRODUCT_MEDIA_PATH,
  attachImage,
  deleteImage,
  downloadObject,
  listProductImages,
  removeObjects,
  reorderImages,
  replaceImageFile,
  setPrimaryImage,
  updateImageDetails,
  type AdminImage,
} from "@/database/admin/media";
import { IMAGE_PROBLEM_TEXT, imageProblem, sniffImage } from "@/lib/image-sniff";
import { AdminForbiddenError, assertRole } from "../guard";
import { idSchema } from "./schemas";

/*
 * Photo actions. The browser has already put the file in Storage (with the staff member's
 * own session); these actions check the stored bytes before a photo is attached, and keep
 * the main photo first: whatever is first in the order is the product's main photo.
 */

export type PhotoResult = { ok: true; images: AdminImage[]; message: string } | { ok: false; message: string };

const GENERIC = "That didn't work. Please try again.";
const MESSAGES: Record<MediaError["code"], string> = {
  not_found: "That photo no longer exists. Reload the page.",
  too_many: "A product can have at most 24 photos. Delete one first.",
  forbidden: "Your account can no longer make this change. Sign in again or ask an admin.",
  order_mismatch: "The photos changed in another tab. Reload the page and try again.",
};

function refused(e: unknown, context: string): PhotoResult {
  if (e instanceof AdminForbiddenError) return { ok: false, message: MESSAGES.forbidden };
  if (e instanceof MediaError) return { ok: false, message: MESSAGES[e.code] };
  console.error(`[admin photos] ${context}`, e);
  return { ok: false, message: GENERIC };
}

async function done(productId: string, message: string): Promise<PhotoResult> {
  updateTag(CATALOGUE_TAG);
  revalidatePath(`/admin/products/${productId}`);
  return { ok: true, images: await listProductImages(productId), message };
}

const altSchema = z.string().trim().max(200, "Keep the description under 200 characters.");
const colourSchema = z.string().trim().max(40, "Keep the colour under 40 characters.");

/** Reads a freshly uploaded file and checks it really is an acceptable photo. Removes it if not. */
async function checkUpload(productId: string, path: string) {
  const match = PRODUCT_MEDIA_PATH.exec(path);
  if (!match || match[1] !== productId) return { ok: false, problem: GENERIC } as const;
  const bytes = await downloadObject(path);
  if (!bytes) return { ok: false, problem: "The upload didn't finish. Please try again." } as const;
  const image = sniffImage(bytes);
  const problem = imageProblem(bytes.length, image);
  if (problem || !image) {
    await removeObjects([path]);
    return { ok: false, problem: IMAGE_PROBLEM_TEXT[problem ?? "not_image"] } as const;
  }
  if (image.ext !== match[2]) {
    await removeObjects([path]);
    return { ok: false, problem: IMAGE_PROBLEM_TEXT.not_image } as const;
  }
  return { ok: true, size: { width: image.width, height: image.height } } as const;
}

export async function attachUploadedPhoto(productId: string, path: string, alt: string): Promise<PhotoResult> {
  const id = idSchema.safeParse(productId);
  const altText = altSchema.safeParse(alt);
  if (!id.success || !altText.success || typeof path !== "string") return { ok: false, message: GENERIC };
  try {
    await assertRole("staff");
    const checked = await checkUpload(id.data, path);
    if (!checked.ok) return { ok: false, message: checked.problem };
    try {
      await attachImage(id.data, path, checked.size, altText.data);
    } catch (e) {
      await removeObjects([path]);
      throw e;
    }
  } catch (e) {
    return refused(e, "attach");
  }
  return done(id.data, "Photo added.");
}

export async function replacePhoto(productId: string, imageId: string, path: string): Promise<PhotoResult> {
  const id = idSchema.safeParse(productId);
  const image = idSchema.safeParse(imageId);
  if (!id.success || !image.success || typeof path !== "string") return { ok: false, message: GENERIC };
  try {
    await assertRole("staff");
    const checked = await checkUpload(id.data, path);
    if (!checked.ok) return { ok: false, message: checked.problem };
    let old: string;
    try {
      old = await replaceImageFile(id.data, image.data, path, checked.size);
    } catch (e) {
      await removeObjects([path]);
      throw e;
    }
    if (old !== path) await removeObjects([old]);
  } catch (e) {
    return refused(e, "replace");
  }
  return done(id.data, "Photo replaced.");
}

export async function savePhotoDetails(productId: string, imageId: string, alt: string, colour: string): Promise<PhotoResult> {
  const id = idSchema.safeParse(productId);
  const image = idSchema.safeParse(imageId);
  const altText = altSchema.safeParse(alt);
  const colourText = colourSchema.safeParse(colour);
  if (!altText.success) return { ok: false, message: altText.error.issues[0].message };
  if (!colourText.success) return { ok: false, message: colourText.error.issues[0].message };
  if (!id.success || !image.success) return { ok: false, message: GENERIC };
  try {
    await assertRole("staff");
    await updateImageDetails(id.data, image.data, { alt: altText.data, colour: colourText.data || null });
  } catch (e) {
    return refused(e, "details");
  }
  return done(id.data, "Photo details saved.");
}

export async function removePhoto(productId: string, imageId: string): Promise<PhotoResult> {
  const id = idSchema.safeParse(productId);
  const image = idSchema.safeParse(imageId);
  if (!id.success || !image.success) return { ok: false, message: GENERIC };
  try {
    await assertRole("staff");
    const path = await deleteImage(id.data, image.data);
    // Placeholder images served by the app itself have no stored file.
    if (!path.startsWith("/")) await removeObjects([path]);
  } catch (e) {
    return refused(e, "delete");
  }
  return done(id.data, "Photo deleted.");
}

/** Saves the photo order; the first photo becomes the main photo. */
export async function arrangePhotos(productId: string, imageIds: string[]): Promise<PhotoResult> {
  const id = idSchema.safeParse(productId);
  const ids = z.array(idSchema).min(1).max(100).safeParse(imageIds);
  if (!id.success || !ids.success) return { ok: false, message: GENERIC };
  try {
    await assertRole("staff");
    await reorderImages(id.data, ids.data);
    await setPrimaryImage(ids.data[0]);
  } catch (e) {
    return refused(e, "arrange");
  }
  return done(id.data, "Photo order saved.");
}
