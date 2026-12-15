"use client";

import { useEffect, useState } from "react";
import { ProductCard } from "@/components/product/product-card";
import { LinkButton } from "@/components/ui/button";
import { fetchProductsBySlugs } from "@/features/catalogue/actions";
import { useWishlist } from "@/features/wishlist/wishlist-store";
import type { Product } from "@/types/catalogue";

export function AccountWishlist() {
  const { slugs, mode, error } = useWishlist();
  const [products, setProducts] = useState<Product[] | null>(null);
  const key = slugs.join(",");

  useEffect(() => {
    let cancelled = false;
    const list = key ? key.split(",") : [];
    const chunks: string[][] = [];
    for (let i = 0; i < list.length; i += 12) chunks.push(list.slice(i, i + 12));
    Promise.all(chunks.map((c) => fetchProductsBySlugs(c))).then((parts) => {
      if (!cancelled) setProducts(parts.flat());
    });
    return () => {
      cancelled = true;
    };
  }, [key]);

  if (error && mode !== "account") {
    return (
      <p role="alert" className="border border-line px-6 py-10 text-center text-ink-2">
        {error}
      </p>
    );
  }
  // Wait for the account list before deciding the wishlist is empty.
  if (products === null || mode !== "account") return <div className="h-40" aria-busy="true" />;
  if (!products.length) {
    return (
      <div className="border border-line px-6 py-10 text-center">
        <p className="text-ink-2">Your wishlist is empty. Tap the heart on any product to save it here.</p>
        <LinkButton href="/collections/all" className="mt-6">
          Browse products
        </LinkButton>
      </div>
    );
  }
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-10 md:gap-x-6 xl:grid-cols-3">
      {products.map((p) => (
        <li key={p.id}>
          <ProductCard product={p} />
        </li>
      ))}
    </ul>
  );
}
