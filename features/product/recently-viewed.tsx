"use client";

import { useEffect, useState } from "react";
import { ProductCard } from "@/components/product/product-card";
import { Container, Eyebrow } from "@/components/ui/container";
import { fetchProductsBySlugs } from "@/features/catalogue/actions";
import { syncRecentlyViewed } from "@/features/wishlist/actions";
import { createLocalStore } from "@/lib/local-store";
import { signedInHint } from "@/lib/session-hint";
import type { Product } from "@/types/catalogue";

/**
 * Recently viewed products. Guests keep slugs in the browser; signed-in customers keep
 * them in their account (recently_viewed_products), and any browser history is moved
 * there on their next product view. Product data is always fetched fresh from the server.
 */
const store = createLocalStore<{ slugs: string[] }>(
  "ik-recent-v1",
  { slugs: [] },
  (v): v is { slugs: string[] } =>
    typeof v === "object" &&
    v !== null &&
    Array.isArray((v as { slugs: unknown }).slugs) &&
    (v as { slugs: unknown[] }).slugs.every((s) => typeof s === "string"),
);

async function recordView(slug: string): Promise<string[]> {
  const localOthers = store.get().slugs.filter((s) => s !== slug);
  if (signedInHint()) {
    const result = await syncRecentlyViewed([slug, ...localOthers].slice(0, 24));
    if (result) {
      store.set({ slugs: [] });
      return result.slugs.filter((s) => s !== slug);
    }
  }
  store.set({ slugs: [slug, ...localOthers].slice(0, 12) });
  return localOthers;
}

export function RecentlyViewed({ currentSlug }: { currentSlug: string }) {
  const [products, setProducts] = useState<Product[]>([]);

  useEffect(() => {
    let cancelled = false;
    recordView(currentSlug)
      .then((others) => (others.length ? fetchProductsBySlugs(others.slice(0, 4)) : []))
      .then((p) => {
        if (!cancelled) setProducts(p);
      })
      .catch(() => {
        // Recently viewed is a convenience; a failure leaves the section hidden.
      });
    return () => {
      cancelled = true;
    };
  }, [currentSlug]);

  if (!products.length) return null;
  return (
    <section className="border-t border-line py-16 md:py-24" aria-labelledby="recent-heading">
      <Container>
        <Eyebrow>Your browsing</Eyebrow>
        <h2 id="recent-heading" className="mt-3 font-display text-display-m">
          Recently viewed
        </h2>
        <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 md:gap-x-6 lg:grid-cols-4">
          {products.map((p) => (
            <li key={p.id}>
              <ProductCard product={p} />
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
