/*
 * Pure helpers for the product editor (unit-tested).
 */

/**
 * Rupees typed by a person ("1299", "1,299.50", "₹ 1,299") as integer paise.
 * Returns null for an empty field and NaN for anything that is not a valid amount.
 */
export function parseRupees(input: string): number | null {
  const text = input.replace(/[₹,\s]/g, "");
  if (text === "") return null;
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(text)) return Number.NaN;
  const [whole, fraction = ""] = text.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

/** Paise as the plain rupee text the form shows ("1299" or "1299.50"). */
export function rupeesText(paise: number | null | undefined): string {
  if (paise == null) return "";
  return paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2);
}

/** Discount from MRP to price, in whole percent rounded down; null when not a discount. */
export function discountPercent(mrp: number | null, price: number | null): number | null {
  if (mrp == null || price == null || mrp <= 0 || price >= mrp) return null;
  return Math.floor(((mrp - price) / mrp) * 100);
}

/** Price after taking `percent` off MRP, rounded to whole rupees (down). */
export function priceFromDiscount(mrp: number, percent: number): number {
  return Math.floor((mrp * (100 - percent)) / 100 / 100) * 100;
}

/** URL slug from a product name: lower case, a–z 0–9 and single hyphens. */
export function slugify(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

/** Variant SKU from the product SKU, colour and size: IK-OVERSHIRT-OLI-M. */
export function variantSku(productSku: string, colour: string, size: string): string {
  const part = (s: string, n: number) => s.toUpperCase().replace(/[^A-Z0-9]+/g, "").slice(0, n);
  return [productSku.toUpperCase(), part(colour, 3) || "X", part(size, 6) || "X"].join("-").slice(0, 64);
}

/** Tags typed as a comma-separated list: trimmed, lower case, unique, at most 20. */
export function parseTags(input: string): string[] {
  const seen = new Set<string>();
  for (const raw of input.split(",")) {
    const t = raw.trim().toLowerCase().replace(/\s+/g, " ");
    if (t && t.length <= 40) seen.add(t);
  }
  return [...seen].slice(0, 20);
}
