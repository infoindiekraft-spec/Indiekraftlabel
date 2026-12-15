import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { isSupabaseConfigured } from "@/lib/env.public";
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
import * as db from "./supabase-source";

/**
 * Catalogue data access: the only module the UI uses to read products.
 *
 * With Supabase configured, reads come from the database (cached for a few minutes and
 * tagged "catalogue" so admin edits can revalidate them). Without it, the labelled
 * development SAMPLE data in sample-data.ts is used, so the storefront still runs.
 */

export const CATALOGUE_TAG = "catalogue";

function cached() {
  cacheTag(CATALOGUE_TAG);
  cacheLife("minutes");
}

const fromDatabase = () => isSupabaseConfigured();
const categoryNames = new Map(SAMPLE_CATEGORIES.map((c) => [c.slug, c.name]));

/** True while the catalogue being shown contains sample rows (drives the site-wide notice). */
export async function catalogueHasSamples(): Promise<boolean> {
  "use cache";
  cached();
  return fromDatabase() ? db.hasSampleProducts() : true;
}

export async function listProducts(query: ProductQuery = {}): Promise<ProductPage> {
  "use cache";
  cached();
  return fromDatabase() ? db.listProducts(query) : queryProducts(SAMPLE_PRODUCTS, query);
}

export async function getProductBySlug(slug: string): Promise<Product | null> {
  "use cache";
  cached();
  if (fromDatabase()) return db.getProductBySlug(slug);
  return SAMPLE_PRODUCTS.find((p) => p.slug === slug) ?? null;
}

export async function getProductsBySlugs(slugs: string[]): Promise<Product[]> {
  "use cache";
  cached();
  if (fromDatabase()) return db.getProductsBySlugs(slugs);
  const bySlug = new Map(SAMPLE_PRODUCTS.map((p) => [p.slug, p]));
  return slugs.flatMap((s) => bySlug.get(s) ?? []);
}

export async function listProductSlugs(): Promise<string[]> {
  "use cache";
  cached();
  return fromDatabase() ? db.listProductSlugs() : SAMPLE_PRODUCTS.map((p) => p.slug);
}

export async function getRelatedProducts(product: Product, limit = 4): Promise<Product[]> {
  return relatedById(product.id, limit);
}

async function relatedById(productId: string, limit: number): Promise<Product[]> {
  "use cache";
  cached();
  if (fromDatabase()) return db.getRelatedProducts(productId, limit);
  const product = SAMPLE_PRODUCTS.find((p) => p.id === productId);
  if (!product) return [];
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
  "use cache";
  cached();
  return fromDatabase() ? db.listCollections() : SAMPLE_COLLECTIONS;
}

export async function getCollectionBySlug(slug: string): Promise<Collection | null> {
  "use cache";
  cached();
  if (fromDatabase()) return db.getCollectionBySlug(slug);
  return SAMPLE_COLLECTIONS.find((c) => c.slug === slug) ?? null;
}

export async function listCategories(): Promise<Category[]> {
  "use cache";
  cached();
  return fromDatabase() ? db.listCategories() : SAMPLE_CATEGORIES;
}

/** Facet options for a collection (or the whole catalogue), before other filters. */
export async function getFacets(collection?: string): Promise<FacetValues> {
  "use cache";
  cached();
  if (fromDatabase()) return db.getFacets(collection);
  const scope = collection
    ? SAMPLE_PRODUCTS.filter((p) => p.collectionSlugs.includes(collection))
    : SAMPLE_PRODUCTS;
  return facetsFor(scope, categoryNames);
}
