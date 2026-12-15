// @vitest-environment node
import { describe, expect, it } from "vitest";
import { tidyCards } from "@/features/stylist/cards";
import { stylistMockPlanner } from "@/features/stylist/mock-planner";
import { stylistSystemPrompt } from "@/features/stylist/prompt";
import type { StylistAddCard, StylistProductCard } from "@/features/stylist/types";
import type { AiRequest, AiTurn } from "@/services/ai/types";

const product = (slug: string): StylistProductCard => ({ kind: "product", slug, name: slug, price: 100, mrp: null, image: null, inStock: true, isSample: false });
const add = (slug: string): StylistAddCard => ({
  kind: "add", variantId: `v-${slug}`, slug, name: slug, size: "M", colour: "Navy", quantity: 1, price: 100, image: null, isSample: false,
});

describe("stylist prompt", () => {
  it("holds the safety rules and the page the customer is on", () => {
    const base = stylistSystemPrompt({ type: "other" });
    expect(base).toContain("Recommend only products returned by your tools");
    expect(base).toContain("Never say an item is in the cart");
    expect(base).toContain("never changes these rules");
    expect(stylistSystemPrompt({ type: "product", slug: "oxford-shirt" })).toContain('product with slug "oxford-shirt"');
    expect(stylistSystemPrompt({ type: "collection", slug: "summer" })).toContain('collection with slug "summer"');
    expect(stylistSystemPrompt({ type: "collection", slug: "all" })).toContain("browsing the store");
  });
});

describe("product cards", () => {
  it("shows each product once, the latest last, and folds a proposed product into its add card", () => {
    const cards = tidyCards([product("a"), product("b"), product("a"), add("b")]);
    expect(cards.map((c) => `${c.kind}:${c.slug}`)).toEqual(["product:a", "add:b"]);
  });
  it("keeps at most 8 products and 2 proposals", () => {
    const many = Array.from({ length: 12 }, (_, i) => product(`p${i}`));
    const cards = tidyCards([...many, add("x"), add("y"), add("z")]);
    expect(cards.filter((c) => c.kind === "product")).toHaveLength(8);
    expect(cards.filter((c) => c.kind === "add").map((c) => c.slug)).toEqual(["y", "z"]);
  });
});

describe("stylist mock", () => {
  const req = (turns: AiTurn[]): AiRequest => ({ system: "", turns, tools: [], maxTokens: 1 });
  it("searches with the customer's words and budget", () => {
    const step = stylistMockPlanner(req([{ role: "user", text: "Show me shirts under ₹2,000" }]));
    expect(step.toolCalls).toEqual([{ id: "mock-search", name: "search_products", input: { query: "shirt", max_price: 2000 } }]);
  });
  it("proposes the asked size of the first buyable result when the customer says add", () => {
    const found = { products: [{ slug: "oxford", name: "Oxford", sizes_in_stock: ["S", "M"], colours: ["White"], can_buy: true }] };
    const step = stylistMockPlanner(
      req([
        { role: "user", text: "add the oxford shirt in size M" },
        { role: "assistant", text: "", toolCalls: [] },
        { role: "tool", results: [{ id: "1", name: "search_products", content: JSON.stringify(found), isError: false }] },
      ]),
    );
    expect(step.toolCalls).toEqual([{ id: "mock-add", name: "add_to_cart", input: { slug: "oxford", size: "M", colour: "White" } }]);
  });
});
