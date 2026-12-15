import type { StylistCard } from "./types";

/**
 * Cards for one reply: each product once (latest wins), at most 8, then up to 2 add-to-cart
 * proposals. A product being proposed for the cart is shown once, on its confirmation card.
 */
export function tidyCards(cards: StylistCard[]): StylistCard[] {
  const products = new Map<string, StylistCard>();
  const adds: StylistCard[] = [];
  for (const c of cards) {
    if (c.kind === "add") adds.push(c);
    else {
      products.delete(c.slug);
      products.set(c.slug, c);
    }
  }
  const proposed = adds.slice(-2);
  const shown = new Set(proposed.map((a) => a.slug));
  return [...[...products.values()].filter((p) => !shown.has(p.slug)).slice(-8), ...proposed];
}
