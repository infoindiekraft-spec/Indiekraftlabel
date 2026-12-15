import "server-only";
import { downloadObject, removeObjects } from "@/database/admin/media";
import { IMAGE_PROBLEM_TEXT, imageProblem, sniffImage } from "@/lib/image-sniff";

export const PRODUCT_MEDIA_PATH = /^products\/([0-9a-f-]{36})\/[A-Za-z0-9_-]{8,64}\.(jpg|png|webp|avif)$/;
export const CAMPAIGN_MEDIA_PATH = /^campaigns\/[A-Za-z0-9_-]{8,64}\.(jpg|png|webp|avif)$/;

export type CheckedUpload = { ok: true; size: { width: number; height: number } } | { ok: false; problem: string };

const NOT_OURS = "That didn't work. Please try again.";

/**
 * Reads a freshly uploaded file and checks it really is an acceptable image whose contents
 * match its name. A file that fails is deleted. `ext` is the extension the path claims.
 */
export async function checkUpload(path: string, ext: string | undefined): Promise<CheckedUpload> {
  if (!ext) return { ok: false, problem: NOT_OURS };
  const bytes = await downloadObject(path);
  if (!bytes) return { ok: false, problem: "The upload didn't finish. Please try again." };
  const image = sniffImage(bytes);
  const problem = imageProblem(bytes.length, image) ?? (image && image.ext !== ext ? "not_image" : null);
  if (problem || !image) {
    await removeObjects([path]);
    return { ok: false, problem: IMAGE_PROBLEM_TEXT[problem ?? "not_image"] };
  }
  return { ok: true, size: { width: image.width, height: image.height } };
}

/** Checks an upload meant for one product's photos. */
export async function checkProductUpload(productId: string, path: string): Promise<CheckedUpload> {
  const match = PRODUCT_MEDIA_PATH.exec(path);
  if (!match || match[1] !== productId) return { ok: false, problem: NOT_OURS };
  return checkUpload(path, match[2]);
}

/** Checks an upload meant for a banner or campaign photo. */
export async function checkCampaignUpload(path: string): Promise<CheckedUpload> {
  const match = CAMPAIGN_MEDIA_PATH.exec(path);
  if (!match) return { ok: false, problem: NOT_OURS };
  return checkUpload(path, match[1]);
}
