import type { Product, ProductVariant } from "@/types/catalogue";
import { sortSizes } from "./catalogue";

/** Pure variant-selection logic shared by quick view and the product page. */

export type ColourOption = { name: string; hex: string; inStock: boolean };
export type SizeOption = { size: string; available: number; exists: boolean };

export function colourOptions(product: Product): ColourOption[] {
  const map = new Map<string, ColourOption>();
  for (const v of product.variants) {
    const o = map.get(v.colour) ?? { name: v.colour, hex: v.colourHex, inStock: false };
    o.inStock ||= v.available > 0;
    map.set(v.colour, o);
  }
  return [...map.values()];
}

/** Every size the product comes in, with stock for the chosen colour. */
export function sizeOptions(product: Product, colour: string | null): SizeOption[] {
  return sortSizes(product.variants.map((v) => v.size)).map((size) => {
    const v = colour ? findVariant(product, colour, size) : undefined;
    return {
      size,
      exists: colour ? Boolean(v) : true,
      available: colour
        ? (v?.available ?? 0)
        : product.variants.filter((x) => x.size === size).reduce((n, x) => n + x.available, 0),
    };
  });
}

export function findVariant(product: Product, colour: string, size: string): ProductVariant | undefined {
  return product.variants.find((v) => v.colour === colour && v.size === size);
}

/** Preselect the first colour that has stock (or simply the first colour). */
export function defaultColour(product: Product): string | null {
  const opts = colourOptions(product);
  return (opts.find((o) => o.inStock) ?? opts[0])?.name ?? null;
}

export const LOW_STOCK_THRESHOLD = 3;

export type Selection = { colour: string | null; size: string | null };

export type SelectionStatus =
  | { kind: "unpriced" }
  | { kind: "need-colour" }
  | { kind: "need-size" }
  | { kind: "unavailable" }
  | { kind: "ok"; variant: ProductVariant; lowStock: boolean };

/** What the "Add to cart" button should do for the current selection. */
export function selectionStatus(product: Product, sel: Selection): SelectionStatus {
  if (product.price === null) return { kind: "unpriced" };
  if (!sel.colour) return { kind: "need-colour" };
  if (!sel.size) return { kind: "need-size" };
  const variant = findVariant(product, sel.colour, sel.size);
  if (!variant || variant.available <= 0) return { kind: "unavailable" };
  return { kind: "ok", variant, lowStock: variant.available <= LOW_STOCK_THRESHOLD };
}
