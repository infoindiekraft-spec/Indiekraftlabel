import type { Paise } from "@/lib/money";

export type ProductImage = {
  src: string;
  alt: string;
  width: number;
  height: number;
  /** Colour this image belongs to, when galleries differ per colour. */
  colour?: string;
};

export type ProductVariant = {
  id: string;
  sku: string;
  size: string;
  colour: string;
  colourHex: string;
  /** Units available to sell (on hand minus reserved). */
  available: number;
  priceOverride?: Paise;
};

export type Product = {
  id: string;
  slug: string;
  sku: string;
  name: string;
  description: string;
  categorySlug: string;
  collectionSlugs: string[];
  material?: string;
  care?: string;
  tags: string[];
  /** Null until the owner sets a price; unpriced products cannot be bought. */
  price: Paise | null;
  mrp: Paise | null;
  images: ProductImage[];
  variants: ProductVariant[];
  isFeatured: boolean;
  isNewArrival: boolean;
  isBestSeller: boolean;
  /** Higher sells more; used for "best selling" sort. */
  salesRank: number;
  createdAt: string;
  /** True for development sample data that must never be shown as real Indiekraft stock. */
  isSample: boolean;
};

export type Category = {
  slug: string;
  name: string;
  image?: ProductImage;
};

export type Collection = {
  slug: string;
  name: string;
  description: string;
  banner?: ProductImage;
  isSample: boolean;
};

export const SORT_OPTIONS = [
  { value: "recommended", label: "Recommended" },
  { value: "newest", label: "Newest" },
  { value: "price-asc", label: "Price: low to high" },
  { value: "price-desc", label: "Price: high to low" },
  { value: "best-selling", label: "Best selling" },
] as const;

export type SortOption = (typeof SORT_OPTIONS)[number]["value"];

export type ProductQuery = {
  collection?: string;
  categories?: string[];
  sizes?: string[];
  colours?: string[];
  minPrice?: Paise;
  maxPrice?: Paise;
  inStockOnly?: boolean;
  search?: string;
  flag?: "featured" | "new" | "best";
  sort?: SortOption;
  page?: number;
  pageSize?: number;
};

export type ProductPage = {
  items: Product[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
};

export type FacetValues = {
  categories: { slug: string; name: string }[];
  sizes: string[];
  colours: { name: string; hex: string }[];
  priceRange: { min: Paise; max: Paise } | null;
};
