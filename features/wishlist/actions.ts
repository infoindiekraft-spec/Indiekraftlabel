"use server";

import { z } from "zod";
import {
  addToWishlist,
  recentSlugs,
  recordViews,
  removeFromWishlist,
  wishlistSlugs,
} from "@/database/shopper-lists";
import { getCurrentUser } from "@/features/auth/session";

const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(160);
const slugList = z.array(slug).max(100);

/** null = not signed in: the browser keeps the list itself. */
export type ServerList = { slugs: string[] } | null;

export async function syncWishlist(localSlugs: unknown): Promise<ServerList> {
  const user = await getCurrentUser();
  if (!user) return null;
  const parsed = slugList.safeParse(localSlugs);
  try {
    if (parsed.success && parsed.data.length) await addToWishlist(user.id, parsed.data);
    return { slugs: await wishlistSlugs(user.id) };
  } catch (e) {
    console.error("[wishlist] sync failed", e);
    throw new Error("Wishlist could not be loaded.");
  }
}

export async function setWishlisted(input: unknown): Promise<ServerList> {
  const user = await getCurrentUser();
  if (!user) return null;
  const parsed = z.object({ slug, saved: z.boolean() }).safeParse(input);
  if (!parsed.success) return { slugs: await wishlistSlugs(user.id) };
  try {
    if (parsed.data.saved) await addToWishlist(user.id, [parsed.data.slug]);
    else await removeFromWishlist(user.id, parsed.data.slug);
    return { slugs: await wishlistSlugs(user.id) };
  } catch (e) {
    console.error("[wishlist] update failed", e);
    throw new Error("Wishlist could not be updated.");
  }
}

export async function syncRecentlyViewed(localSlugs: unknown): Promise<ServerList> {
  const user = await getCurrentUser();
  if (!user) return null;
  const parsed = z.array(slug).max(24).safeParse(localSlugs);
  try {
    if (parsed.success && parsed.data.length) await recordViews(user.id, parsed.data);
    return { slugs: await recentSlugs(user.id) };
  } catch (e) {
    console.error("[recently viewed] sync failed", e);
    return null;
  }
}
