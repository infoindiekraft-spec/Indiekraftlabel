import type { Product } from "@/types/catalogue";

/** Pure catalogue helpers shared by server data access and UI. */

export const SIZE_ORDER = [
  "XS", "S", "M", "L", "XL", "XXL", "3XL", "4XL", "5XL", "6XL",
  "20", "22", "24", "26", "28", "30", "32", "34", "36", "38",
];

export function sortSizes(sizes: Iterable<string>): string[] {
  return [...new Set(sizes)].sort((a, b) => {
    const ia = SIZE_ORDER.indexOf(a);
    const ib = SIZE_ORDER.indexOf(b);
    if (ia === -1 && ib === -1) return a.localeCompare(b);
    if (ia === -1) return 1;
    if (ib === -1) return -1;
    return ia - ib;
  });
}

export function isInStock(product: Product): boolean {
  return product.variants.some((v) => v.available > 0);
}
