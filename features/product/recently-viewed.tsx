"use client";

import { useEffect, useState } from "react";
import { ProductCard } from "@/components/product/product-card";
import { Container, Eyebrow } from "@/components/ui/container";
import { createLocalStore } from "@/lib/local-store";
import type { Product } from "@/types/catalogue";
import { fetchProductsBySlugs } from "@/features/catalogue/actions";

/**
 * Recently viewed products, kept in the browser (P4.2 adds the
 * recently_viewed_products table for signed-in customers).
 * Only slugs are stored; product data is fetched fresh from the server.
 */
const store = createLocalStore<{ slugs: string[] }>(
  "ik-recent-v1",
  { slugs: [] },
  (v): v is { slugs: string[] } =>
    typeof v === "object" && v !== null && Array.isArray((v as { slugs: unknown }).slugs),
);

export function RecentlyViewed({ currentSlug }: { currentSlug: string }) {
  const [products, setProducts] = useState<Product[]>([]);

  useEffect(() => {
    const others = store.get().slugs.filter((s) => s !== currentSlug);
    store.set({ slugs: [currentSlug, ...others].slice(0, 12) });
    const previous = others.slice(0, 4);
    if (!previous.length) return;
    let cancelled = false;
    fetchProductsBySlugs(previous).then((p) => {
      if (!cancelled) setProducts(p);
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
