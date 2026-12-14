import type { Category, Collection, Product, ProductImage } from "@/types/catalogue";

/*
 * ──────────────────────────────────────────────────────────────────────────
 *  DEVELOPMENT SAMPLE DATA — NOT INDIEKRAFT PRODUCTS.
 *  Names, prices, materials and stock below are made up for building and
 *  testing the UI. They are used only when Supabase is not configured and are
 *  always shown with a visible "Sample" marker. Replace with the real catalogue
 *  through the admin (Phase 5) once Supabase is set up (Phase 3).
 * ──────────────────────────────────────────────────────────────────────────
 */

const img = (name: string, alt: string, w = 1200, h = 1500): ProductImage => ({
  src: `/placeholders/${name}.svg`,
  alt,
  width: w,
  height: h,
});

export const SAMPLE_CATEGORIES: Category[] = [
  { slug: "shirts", name: "Shirts", image: img("category-shirts", "Shirts category placeholder", 1000, 1250) },
  { slug: "t-shirts", name: "T-shirts", image: img("category-t-shirts", "T-shirts category placeholder", 1000, 1250) },
  { slug: "trousers", name: "Trousers", image: img("category-trousers", "Trousers category placeholder", 1000, 1250) },
  { slug: "outerwear", name: "Outerwear", image: img("category-outerwear", "Outerwear category placeholder", 1000, 1250) },
];

export const SAMPLE_COLLECTIONS: Collection[] = [
  {
    slug: "sample-collection-one",
    name: "Sample Collection One",
    description: "Placeholder collection for development. Replace in admin.",
    banner: img("collection-1", "Collection banner placeholder", 1600, 1000),
    isSample: true,
  },
  {
    slug: "sample-collection-two",
    name: "Sample Collection Two",
    description: "Placeholder collection for development. Replace in admin.",
    banner: img("collection-2", "Collection banner placeholder", 1600, 1000),
    isSample: true,
  },
  {
    slug: "sample-essentials",
    name: "Sample Essentials",
    description: "Placeholder collection for development. Replace in admin.",
    banner: img("collection-3", "Collection banner placeholder", 1600, 1000),
    isSample: true,
  },
];

const COLOURS = {
  Black: "#1B1B1B",
  White: "#F4F4F0",
  Olive: "#5E6142",
  Navy: "#1F2A44",
  Sand: "#C8B79A",
  Grey: "#8C8C88",
} as const;
type ColourName = keyof typeof COLOURS;

type Seed = {
  n: number;
  name: string;
  category: string;
  collections: string[];
  price: number | null; // rupees
  mrp: number | null; // rupees
  sizes: string[];
  colours: ColourName[];
  flags?: Partial<Pick<Product, "isFeatured" | "isNewArrival" | "isBestSeller">>;
  salesRank: number;
  createdAt: string;
  /** Stock per variant index; missing entries default to 5. */
  stock?: Record<string, number>;
  tags: string[];
};

const SEEDS: Seed[] = [
  { n: 1, name: "Sample Overshirt", category: "shirts", collections: ["sample-collection-one", "sample-essentials"], price: 2490, mrp: 2990, sizes: ["S", "M", "L", "XL"], colours: ["Olive", "Black"], flags: { isFeatured: true, isBestSeller: true }, salesRank: 90, createdAt: "2026-10-02", stock: { "Olive/XL": 0, "Black/S": 0 }, tags: ["layering", "casual"] },
  { n: 2, name: "Sample Oxford Shirt", category: "shirts", collections: ["sample-essentials"], price: 1890, mrp: 1890, sizes: ["S", "M", "L", "XL"], colours: ["White", "Navy"], flags: { isBestSeller: true }, salesRank: 80, createdAt: "2026-08-14", tags: ["office", "smart casual"] },
  { n: 3, name: "Sample Heavyweight Tee", category: "t-shirts", collections: ["sample-essentials", "sample-collection-two"], price: 990, mrp: 1290, sizes: ["S", "M", "L", "XL", "XXL"], colours: ["Black", "White", "Grey"], flags: { isBestSeller: true, isFeatured: true }, salesRank: 95, createdAt: "2026-09-20", stock: { "Grey/S": 0, "Grey/M": 2 }, tags: ["everyday", "casual"] },
  { n: 4, name: "Sample Pleated Trouser", category: "trousers", collections: ["sample-collection-one"], price: 2790, mrp: 3290, sizes: ["30", "32", "34", "36"], colours: ["Sand", "Black"], flags: { isNewArrival: true, isFeatured: true }, salesRank: 60, createdAt: "2026-11-28", tags: ["smart casual", "dinner"] },
  { n: 5, name: "Sample Chore Jacket", category: "outerwear", collections: ["sample-collection-two"], price: 3990, mrp: 4490, sizes: ["M", "L", "XL"], colours: ["Navy"], flags: { isNewArrival: true }, salesRank: 40, createdAt: "2026-12-01", stock: { "Navy/M": 1 }, tags: ["layering", "winter"] },
  { n: 6, name: "Sample Linen Shirt", category: "shirts", collections: ["sample-collection-two"], price: 2190, mrp: 2190, sizes: ["S", "M", "L"], colours: ["Sand", "White"], flags: { isNewArrival: true }, salesRank: 55, createdAt: "2026-11-10", tags: ["summer", "date"] },
  { n: 7, name: "Sample Relaxed Chino", category: "trousers", collections: ["sample-essentials"], price: 2290, mrp: 2590, sizes: ["28", "30", "32", "34", "36"], colours: ["Olive", "Sand", "Navy"], salesRank: 70, createdAt: "2026-07-30", tags: ["everyday", "office"] },
  // Unpriced and sold out, to exercise those states in the UI.
  { n: 8, name: "Sample Knit Polo", category: "t-shirts", collections: ["sample-collection-one"], price: null, mrp: null, sizes: ["S", "M", "L"], colours: ["Black"], flags: { isNewArrival: true }, salesRank: 10, createdAt: "2026-12-10", stock: { "Black/S": 0, "Black/M": 0, "Black/L": 0 }, tags: ["smart casual"] },
];

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

export const SAMPLE_PRODUCTS: Product[] = SEEDS.map((s) => {
  const slug = slugify(s.name);
  const sku = `SAMPLE-${String(s.n).padStart(3, "0")}`;
  return {
    id: `sample-${s.n}`,
    slug,
    sku,
    name: s.name,
    description:
      "Sample description for development. This text, the price and the stock are placeholders, not Indiekraft product information.",
    categorySlug: s.category,
    collectionSlugs: s.collections,
    material: "Sample fabric (placeholder)",
    care: "Sample care instructions (placeholder)",
    tags: s.tags,
    price: s.price === null ? null : s.price * 100,
    mrp: s.mrp === null ? null : s.mrp * 100,
    images: [
      img(`product-${s.n}-a`, `${s.name}, placeholder front image`),
      img(`product-${s.n}-b`, `${s.name}, placeholder detail image`),
    ],
    variants: s.colours.flatMap((colour) =>
      s.sizes.map((size) => ({
        id: `${sku}-${colour}-${size}`.toLowerCase(),
        sku: `${sku}-${colour.slice(0, 3).toUpperCase()}-${size}`,
        size,
        colour,
        colourHex: COLOURS[colour],
        available: s.stock?.[`${colour}/${size}`] ?? 5,
      })),
    ),
    isFeatured: s.flags?.isFeatured ?? false,
    isNewArrival: s.flags?.isNewArrival ?? false,
    isBestSeller: s.flags?.isBestSeller ?? false,
    salesRank: s.salesRank,
    createdAt: s.createdAt,
    isSample: true,
  };
});
