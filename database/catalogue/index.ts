import "server-only";

import type {
  Category,
  Collection,
  FacetValues,
  Product,
  ProductPage,
  ProductQuery,
} from "@/types/catalogue";
import { facetsFor, queryProducts } from "./query";
import { SAMPLE_CATEGORIES, SAMPLE_COLLECTIONS, SAMPLE_PRODUCTS } from "./sample-data";

/**
 * Catalogue data access. The only module the UI uses to read products.
 *
 * Phase 2: backed by development SAMPLE data.
 * Phase 3 (P3.6): switches to Supabase when it is configured; sample data then
 * remains only for local development and tests.
 */

export const usingSampleCatalogue = true;

const categoryNames = new Map(SAMPLE_CATEGORIES.map((c) => [c.slug, c.name]));

export async function listProducts(query: ProductQuery = {}): Promise<ProductPage> {
  return queryProducts(SAMPLE_PRODUCTS, query);
}

export async function getProductBySlug(slug: string): Promise<Product | null> {
  return SAMPLE_PRODUCTS.find((p) => p.slug === slug) ?? null;
}

export async function getProductsBySlugs(slugs: string[]): Promise<Product[]> {
  const bySlug = new Map(SAMPLE_PRODUCTS.map((p) => [p.slug, p]));
  return slugs.flatMap((s) => bySlug.get(s) ?? []);
}

export async function listProductSlugs(): Promise<string[]> {
  return SAMPLE_PRODUCTS.map((p) => p.slug);
}

export async function getRelatedProducts(product: Product, limit = 4): Promise<Product[]> {
  return SAMPLE_PRODUCTS.filter((p) => p.id !== product.id)
    .map((p) => ({
      p,
      score:
        (p.categorySlug === product.categorySlug ? 2 : 0) +
        p.collectionSlugs.filter((c) => product.collectionSlugs.includes(c)).length +
        p.tags.filter((t) => product.tags.includes(t)).length,
    }))
    .sort((a, b) => b.score - a.score || b.p.salesRank - a.p.salesRank)
    .slice(0, limit)
    .map(({ p }) => p);
}

export async function listCollections(): Promise<Collection[]> {
  return SAMPLE_COLLECTIONS;
}

export async function getCollectionBySlug(slug: string): Promise<Collection | null> {
  return SAMPLE_COLLECTIONS.find((c) => c.slug === slug) ?? null;
}

export async function listCategories(): Promise<Category[]> {
  return SAMPLE_CATEGORIES;
}

/** Facet options for a collection (or the whole catalogue), before other filters. */
export async function getFacets(collection?: string): Promise<FacetValues> {
  const scope = collection
    ? SAMPLE_PRODUCTS.filter((p) => p.collectionSlugs.includes(collection))
    : SAMPLE_PRODUCTS;
  return facetsFor(scope, categoryNames);
}
