"use client";

import { createLocalStore } from "@/lib/local-store";

/**
 * Phase 2 wishlist: product slugs kept in the browser. P4.2 moves it to the
 * `wishlists` table for signed-in customers and merges this list on login.
 */
type WishlistState = { slugs: string[] };

const isState = (v: unknown): v is WishlistState =>
  typeof v === "object" &&
  v !== null &&
  Array.isArray((v as WishlistState).slugs) &&
  (v as WishlistState).slugs.every((s) => typeof s === "string");

const store = createLocalStore<WishlistState>("ik-wishlist-v1", { slugs: [] }, isState);

export const useWishlist = store.useValue;

export function toggleWishlist(slug: string) {
  store.set((s) => ({
    slugs: s.slugs.includes(slug) ? s.slugs.filter((x) => x !== slug) : [slug, ...s.slugs].slice(0, 100),
  }));
}
