import "server-only";
import { z } from "zod";
import { getCollectionBySlug, getFacets, getProductBySlug, getRelatedProducts, listCategories, listCollections, listProducts } from "@/database/catalogue";
import { defineTool, ToolError, type AiTool } from "@/features/ai/tools";
import { isSupabaseConfigured } from "@/lib/env.public";
import { formatINR } from "@/lib/money";
import { getAdminSupabase } from "@/lib/supabase/admin";
import type { Product, ProductQuery } from "@/types/catalogue";
import { MAX_LINE_QUANTITY } from "@/features/cart/pricing";
import type { StylistCard } from "./types";

/*
 * The stylist's tools. Each takes checked input and reads the catalogue through the same
 * data layer as the storefront (fixed queries and SQL functions). Stock comes live from
 * get_variant_availability, not from the cached catalogue. The model sees slugs, names,
 * prices in rupees and stock states, never internal ids.
 */

export type StylistCtx = Record<string, never>;
type Tool = AiTool<StylistCtx, StylistCard>;

const slug = z.string().regex(/^[a-z0-9-]{1,100}$/, "a product or collection slug from an earlier result");
const rupees = z.number().int().min(1).max(10_000_000);
const LOW_STOCK = 3;
const RESULT_LIMIT = 6;

/** Live sellable units per variant id. */
async function liveStock(productIds: string[]): Promise<Map<string, number>> {
  if (!productIds.length || !isSupabaseConfigured()) return new Map();
  const { data, error } = await getAdminSupabase().rpc("get_variant_availability", { p_product_ids: productIds });
  if (error) throw new Error(`availability: ${error.code}`);
  return new Map(data.map((r) => [r.variant_id, r.available]));
}

/** Products with live stock applied to their variants. */
async function withLiveStock(products: Product[]): Promise<Product[]> {
  const stock = await liveStock(products.map((p) => p.id));
  if (!stock.size) return products;
  return products.map((p) => ({ ...p, variants: p.variants.map((v) => ({ ...v, available: stock.get(v.id) ?? 0 })) }));
}

const priceText = (paise: number | null) => (paise === null ? "not on sale yet" : formatINR(paise));
const inStockSizes = (p: Product) => [...new Set(p.variants.filter((v) => v.available > 0).map((v) => v.size))];
const colours = (p: Product) => [...new Set(p.variants.map((v) => v.colour))];

function summary(p: Product) {
  const sizes = inStockSizes(p);
  return {
    slug: p.slug,
    name: p.name,
    url: `/products/${p.slug}`,
    price: priceText(p.price),
    ...(p.mrp !== null && p.price !== null && p.mrp > p.price ? { was: formatINR(p.mrp) } : {}),
    category: p.categorySlug,
    colours: colours(p),
    sizes_in_stock: sizes,
    can_buy: p.price !== null && sizes.length > 0,
    ...(p.tags.length ? { tags: p.tags.slice(0, 8) } : {}),
    ...(p.isSample ? { sample: "development sample, not a real Indiekraft product" } : {}),
  };
}

function card(p: Product): StylistCard {
  const image = p.images[0];
  return {
    kind: "product",
    slug: p.slug,
    name: p.name,
    price: p.price,
    mrp: p.mrp,
    image: image ? { src: image.src, alt: image.alt } : null,
    inStock: p.price !== null && inStockSizes(p).length > 0,
    isSample: p.isSample,
  };
}

async function results(query: ProductQuery) {
  const page = await listProducts({ ...query, page: 1, pageSize: RESULT_LIMIT });
  const items = await withLiveStock(page.items);
  return {
    forModel: { total_matches: page.total, shown: items.length, products: items.map(summary) },
    ui: items.map(card),
  };
}

async function productOrFail(productSlug: string): Promise<Product> {
  const product = await getProductBySlug(productSlug);
  if (!product) throw new ToolError(`There is no product "${productSlug}". Search again and use a slug from the results.`);
  return (await withLiveStock([product]))[0];
}

function stockState(available: number) {
  if (available <= 0) return "sold out";
  return available <= LOW_STOCK ? `only ${available} left` : "in stock";
}

const searchProducts = defineTool({
  name: "search_products",
  description:
    "Search the Indiekraft catalogue. Use words that could appear in product names, descriptions or tags (e.g. 'linen shirt', 'oxford'), and/or filters. Prices are in whole rupees. Returns up to 6 products with live sizes in stock; the customer sees them as cards.",
  input: z.object({
    query: z.string().trim().min(1).max(100).optional(),
    category: z.string().regex(/^[a-z0-9-]{1,60}$/).optional().describe("category slug from get_catalogue_options"),
    colour: z.string().trim().min(1).max(40).optional(),
    size: z.string().trim().min(1).max(20).optional(),
    min_price: rupees.optional(),
    max_price: rupees.optional(),
    in_stock_only: z.boolean().optional().describe("default true"),
    sort: z.enum(["recommended", "newest", "price-asc", "price-desc", "best-selling"]).optional(),
  }),
  async run(input) {
    return results({
      search: input.query,
      categories: input.category ? [input.category] : undefined,
      colours: input.colour ? [input.colour] : undefined,
      sizes: input.size ? [input.size] : undefined,
      minPrice: input.min_price ? input.min_price * 100 : undefined,
      maxPrice: input.max_price ? input.max_price * 100 : undefined,
      inStockOnly: input.in_stock_only ?? true,
      sort: input.sort,
    });
  },
});

const catalogueOptions = defineTool({
  name: "get_catalogue_options",
  description: "List the store's categories, collections, colours, sizes and price range, to choose search filters.",
  input: z.object({}),
  async run() {
    const [categories, collections, facets] = await Promise.all([listCategories(), listCollections(), getFacets()]);
    return {
      forModel: {
        categories: categories.map((c) => ({ slug: c.slug, name: c.name })),
        collections: collections.map((c) => ({ slug: c.slug, name: c.name })),
        colours: facets.colours.map((c) => c.name),
        sizes: facets.sizes,
        price_range: facets.priceRange ? { from: formatINR(facets.priceRange.min), to: formatINR(facets.priceRange.max) } : null,
      },
    };
  },
});

const productDetails = defineTool({
  name: "get_product_details",
  description: "Full details of one product: description, material, care, price, colours and live stock by size.",
  input: z.object({ slug }),
  async run({ slug: s }) {
    const p = await productOrFail(s);
    return {
      forModel: {
        ...summary(p),
        description: p.description.slice(0, 800),
        ...(p.material ? { material: p.material } : {}),
        ...(p.care ? { care: p.care } : {}),
        stock: p.variants.map((v) => ({ colour: v.colour, size: v.size, state: stockState(v.available) })),
        size_guide: "on the product page (measurements only as the store publishes them)",
      },
      ui: [card(p)],
    };
  },
});

const availableSizes = defineTool({
  name: "get_available_sizes",
  description: "Sizes of a product that are in stock right now, optionally for one colour.",
  input: z.object({ slug, colour: z.string().trim().min(1).max(40).optional() }),
  async run({ slug: s, colour }) {
    const p = await productOrFail(s);
    const variants = colour ? p.variants.filter((v) => v.colour.toLowerCase() === colour.toLowerCase()) : p.variants;
    if (colour && !variants.length) throw new ToolError(`"${p.name}" is not made in ${colour}. Colours: ${colours(p).join(", ")}.`);
    return {
      forModel: {
        product: p.name,
        ...(colour ? { colour } : {}),
        sizes_in_stock: [...new Set(variants.filter((v) => v.available > 0).map((v) => v.size))],
        sold_out_sizes: [...new Set(variants.filter((v) => v.available <= 0).map((v) => v.size))],
        can_buy: p.price !== null,
      },
    };
  },
});

const inventory = defineTool({
  name: "get_inventory",
  description: "Live stock state (in stock, only a few left, sold out) for every size and colour of a product.",
  input: z.object({ slug }),
  async run({ slug: s }) {
    const p = await productOrFail(s);
    return {
      forModel: {
        product: p.name,
        stock: p.variants.map((v) => ({ colour: v.colour, size: v.size, state: stockState(v.available) })),
      },
    };
  },
});

const recommendations = defineTool({
  name: "get_recommendations",
  description: "The store's own picks: best sellers, new arrivals or featured pieces, optionally within a category and budget (whole rupees). In stock only.",
  input: z.object({
    kind: z.enum(["best_sellers", "new_arrivals", "featured"]),
    category: z.string().regex(/^[a-z0-9-]{1,60}$/).optional(),
    max_price: rupees.optional(),
  }),
  async run(input) {
    const flag = input.kind === "best_sellers" ? "best" : input.kind === "new_arrivals" ? "new" : "featured";
    return results({
      flag,
      categories: input.category ? [input.category] : undefined,
      maxPrice: input.max_price ? input.max_price * 100 : undefined,
      inStockOnly: true,
      sort: input.kind === "new_arrivals" ? "newest" : "best-selling",
    });
  },
});

const relatedProducts = defineTool({
  name: "get_related_products",
  description: "Products similar to or that go with a given product (same category, collection or tags).",
  input: z.object({ slug }),
  async run({ slug: s }) {
    const p = await getProductBySlug(s);
    if (!p) throw new ToolError(`There is no product "${s}".`);
    const related = await withLiveStock(await getRelatedProducts(p, RESULT_LIMIT));
    return { forModel: { for: p.name, products: related.map(summary) }, ui: related.map(card) };
  },
});

const collectionProducts = defineTool({
  name: "get_collection_products",
  description: "Products in one collection, optionally within a budget (whole rupees).",
  input: z.object({
    slug,
    max_price: rupees.optional(),
    sort: z.enum(["recommended", "newest", "price-asc", "price-desc", "best-selling"]).optional(),
  }),
  async run(input) {
    const collection = await getCollectionBySlug(input.slug);
    if (!collection) throw new ToolError(`There is no collection "${input.slug}". Use get_catalogue_options.`);
    const found = await results({
      collection: input.slug,
      maxPrice: input.max_price ? input.max_price * 100 : undefined,
      inStockOnly: true,
      sort: input.sort,
    });
    return { ...found, forModel: { collection: collection.name, ...found.forModel } };
  },
});

const addToCart = defineTool({
  name: "add_to_cart",
  description:
    "Propose adding a product to the customer's cart. Call it only after the customer has clearly asked for this exact product, size (and colour if there are several) and quantity. It shows a confirmation card; the item is added only when the customer taps the card's Add to cart button.",
  input: z.object({
    slug,
    size: z.string().trim().min(1).max(20),
    colour: z.string().trim().min(1).max(40).optional(),
    quantity: z.number().int().min(1).max(MAX_LINE_QUANTITY).optional(),
  }),
  async run(input) {
    const p = await productOrFail(input.slug);
    if (p.price === null) throw new ToolError(`"${p.name}" is not on sale yet, so it cannot be added.`);
    const sameSize = p.variants.filter((v) => v.size.toLowerCase() === input.size.toLowerCase());
    if (!sameSize.length) throw new ToolError(`"${p.name}" has no size ${input.size}. Sizes: ${[...new Set(p.variants.map((v) => v.size))].join(", ")}.`);
    const shades = [...new Set(sameSize.map((v) => v.colour))];
    let variant = sameSize[0];
    if (input.colour) {
      const match = sameSize.find((v) => v.colour.toLowerCase() === input.colour!.toLowerCase());
      if (!match) throw new ToolError(`Size ${input.size} of "${p.name}" comes in: ${shades.join(", ")}.`);
      variant = match;
    } else if (shades.length > 1) {
      throw new ToolError(`Ask the customer which colour: ${shades.join(", ")}.`);
    }
    if (variant.available <= 0) {
      const other = inStockSizes(p);
      throw new ToolError(`${variant.size} in ${variant.colour} is sold out.${other.length ? ` In stock: ${other.join(", ")}.` : " The product is sold out."}`);
    }
    const quantity = Math.min(input.quantity ?? 1, variant.available, MAX_LINE_QUANTITY);
    const image = p.images.find((i) => i.colour === variant.colour) ?? p.images[0];
    return {
      forModel: {
        status: "waiting for the customer to tap Add to cart on the card",
        not_added_yet: true,
        product: p.name,
        size: variant.size,
        colour: variant.colour,
        quantity,
        price_each: formatINR(variant.priceOverride ?? p.price),
      },
      ui: [
        {
          kind: "add",
          variantId: variant.id,
          slug: p.slug,
          name: p.name,
          size: variant.size,
          colour: variant.colour,
          quantity,
          price: variant.priceOverride ?? p.price,
          image: image ? { src: image.src, alt: image.alt } : null,
          isSample: p.isSample,
        },
      ],
    };
  },
});

export const STYLIST_TOOLS: Tool[] = [
  searchProducts,
  catalogueOptions,
  productDetails,
  availableSizes,
  inventory,
  recommendations,
  relatedProducts,
  collectionProducts,
  addToCart,
] as Tool[];
