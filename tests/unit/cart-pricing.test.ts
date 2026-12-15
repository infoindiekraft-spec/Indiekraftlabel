import { describe, expect, it } from "vitest";
import { priceCart } from "@/features/cart/pricing";
import type { CartVariantDetails } from "@/types/cart";

const detail = (id: string, over: Partial<CartVariantDetails> = {}): CartVariantDetails => ({
  variantId: id,
  productId: "p1",
  productSlug: "shirt",
  name: "Shirt",
  size: "M",
  colour: "Black",
  unitPrice: 199900,
  mrp: 249900,
  available: 5,
  image: null,
  isSample: false,
  ...over,
});

describe("priceCart", () => {
  it("prices lines from server details and sums the subtotal", () => {
    const cart = priceCart(
      [{ variantId: "a", quantity: 2 }, { variantId: "b", quantity: 1 }],
      new Map([["a", detail("a")], ["b", detail("b", { unitPrice: 99900 })]]),
    );
    expect(cart.lines.map((l) => l.lineTotal)).toEqual([399800, 99900]);
    expect(cart.subtotal).toBe(499700);
    expect(cart.itemCount).toBe(3);
    expect(cart.hasIssues).toBe(false);
  });

  it("flags quantities above stock", () => {
    const cart = priceCart([{ variantId: "a", quantity: 4 }], new Map([["a", detail("a", { available: 2 })]]));
    expect(cart.lines[0].status).toBe("insufficient");
    expect(cart.hasIssues).toBe(true);
  });

  it("keeps sold-out, unpriced and vanished lines visible but out of the subtotal", () => {
    const cart = priceCart(
      [
        { variantId: "sold", quantity: 1 },
        { variantId: "unpriced", quantity: 1 },
        { variantId: "gone", quantity: 1 },
      ],
      new Map([
        ["sold", detail("sold", { available: 0 })],
        ["unpriced", detail("unpriced", { unitPrice: null })],
      ]),
    );
    expect(cart.lines.map((l) => l.status)).toEqual(["sold-out", "unavailable", "unavailable"]);
    expect(cart.subtotal).toBe(0);
    expect(cart.lines[2].name).toBe("Item no longer available");
  });
});
