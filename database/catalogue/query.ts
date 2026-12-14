import type {
  FacetValues,
  Product,
  ProductPage,
  ProductQuery,
} from "@/types/catalogue";
import { isInStock, sortSizes } from "@/lib/catalogue";

/**
 * In-memory implementation of catalogue filtering and sorting.
 * Used by the sample source; the Supabase source (P3.6) does the same in SQL.
 */

function matches(product: Product, q: ProductQuery): boolean {
  if (q.collection && !product.collectionSlugs.includes(q.collection)) return false;
  if (q.categories?.length && !q.categories.includes(product.categorySlug)) return false;
  if (q.flag === "featured" && !product.isFeatured) return false;
  if (q.flag === "new" && !product.isNewArrival) return false;
  if (q.flag === "best" && !product.isBestSeller) return false;

  // Size and colour filters match a single variant that has both, and stock if asked.
  if (q.sizes?.length || q.colours?.length || q.inStockOnly) {
    const ok = product.variants.some(
      (v) =>
        (!q.sizes?.length || q.sizes.includes(v.size)) &&
        (!q.colours?.length || q.colours.includes(v.colour)) &&
        (!q.inStockOnly || v.available > 0),
    );
    if (!ok) return false;
  }

  if (q.minPrice !== undefined || q.maxPrice !== undefined) {
    if (product.price === null) return false;
    if (q.minPrice !== undefined && product.price < q.minPrice) return false;
    if (q.maxPrice !== undefined && product.price > q.maxPrice) return false;
  }

  if (q.search) {
    const terms = q.search.toLowerCase().split(/\s+/).filter(Boolean);
    const haystack = [
      product.name,
      product.description,
      product.categorySlug,
      product.material ?? "",
      ...product.tags,
      ...product.variants.map((v) => v.colour),
    ]
      .join(" ")
      .toLowerCase();
    if (!terms.every((t) => haystack.includes(t))) return false;
  }
  return true;
}

function compare(sort: ProductQuery["sort"]) {
  return (a: Product, b: Product): number => {
    switch (sort) {
      case "newest":
        return b.createdAt.localeCompare(a.createdAt);
      case "price-asc":
        // Unpriced products go last in both price sorts.
        return (a.price ?? Number.MAX_SAFE_INTEGER) - (b.price ?? Number.MAX_SAFE_INTEGER);
      case "price-desc":
        return (b.price ?? -1) - (a.price ?? -1);
      case "best-selling":
        return b.salesRank - a.salesRank;
      case "recommended":
      default:
        // Featured first, then in-stock, then best sellers.
        return (
          Number(b.isFeatured) - Number(a.isFeatured) ||
          Number(isInStock(b)) - Number(isInStock(a)) ||
          b.salesRank - a.salesRank
        );
    }
  };
}

export function queryProducts(all: Product[], q: ProductQuery): ProductPage {
  const pageSize = Math.min(Math.max(q.pageSize ?? 12, 1), 48);
  const filtered = all.filter((p) => matches(p, q)).sort(compare(q.sort));
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.min(Math.max(q.page ?? 1, 1), pageCount);
  return {
    items: filtered.slice((page - 1) * pageSize, page * pageSize),
    total: filtered.length,
    page,
    pageSize,
    pageCount,
  };
}

export function facetsFor(products: Product[], categoryNames: Map<string, string>): FacetValues {
  const colours = new Map<string, string>();
  const sizes: string[] = [];
  const prices: number[] = [];
  const categories = new Set<string>();
  for (const p of products) {
    categories.add(p.categorySlug);
    if (p.price !== null) prices.push(p.price);
    for (const v of p.variants) {
      sizes.push(v.size);
      colours.set(v.colour, v.colourHex);
    }
  }
  return {
    categories: [...categories].map((slug) => ({ slug, name: categoryNames.get(slug) ?? slug })),
    sizes: sortSizes(sizes),
    colours: [...colours].map(([name, hex]) => ({ name, hex })),
    priceRange: prices.length ? { min: Math.min(...prices), max: Math.max(...prices) } : null,
  };
}
