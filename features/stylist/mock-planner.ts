import type { MockPlanner } from "@/services/ai/mock";
import type { AiTurn } from "@/services/ai/types";

/*
 * Deterministic stand-in for the model in development and tests (AI_PROVIDER=mock): searches
 * the catalogue with the customer's words, and when they say "add", proposes the first
 * in-stock size of the first result. It exercises the real tools and cards.
 */

type Found = { products?: { slug: string; name: string; sizes_in_stock: string[]; colours: string[]; can_buy: boolean }[] };

const STOP = new Set(["a", "an", "the", "for", "me", "my", "i", "want", "need", "show", "some", "something", "please", "add", "to", "cart", "under", "below", "with", "and", "in", "size", "of", "what", "goes", "any", "do", "you", "have"]);

export const stylistMockPlanner: MockPlanner = ({ turns }) => {
  const lastUser = [...turns].reverse().find((t): t is Extract<AiTurn, { role: "user" }> => t.role === "user")!;
  const text = lastUser.text.toLowerCase();
  const last = turns.at(-1)!;
  const wantsAdd = /\badd\b/.test(text);

  if (last.role === "user") {
    const budget = text.match(/(?:under|below)\s*(?:₹|rs\.?\s*)?([\d,]{3,7})/);
    const words = (
      text
        .replace(/(?:under|below)\s*(?:₹|rs\.?\s*)?[\d,]+/g, " ")
        .replace(/\bsize\s+\S+/g, " ")
        .match(/[a-z][a-z0-9-]*/g) ?? []
    )
      .filter((w) => !STOP.has(w))
      // Product text says "shirt", customers say "shirts".
      .map((w) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w));
    return {
      text: "",
      toolCalls: [
        {
          id: "mock-search",
          name: "search_products",
          input: {
            ...(words.length ? { query: words.slice(0, 3).join(" ") } : {}),
            ...(budget ? { max_price: Number(budget[1].replace(/,/g, "")) } : {}),
          },
        },
      ],
      stop: "tool_use",
    };
  }

  if (last.role === "tool") {
    const result = last.results[0];
    if (result.isError) return { text: `That didn't work: ${result.content}`, toolCalls: [], stop: "done" };
    if (result.name === "add_to_cart") return { text: "Tap Add to cart on the card to confirm.", toolCalls: [], stop: "done" };
    const found = JSON.parse(result.content) as Found;
    const products = found.products ?? [];
    if (!products.length) return { text: "I couldn't find anything matching that. Try different words or browse the collections.", toolCalls: [], stop: "done" };
    const buyable = products.find((p) => p.can_buy);
    if (wantsAdd && buyable) {
      const size = text.match(/\bsize\s+([a-z0-9]+)/)?.[1]?.toUpperCase() ?? buyable.sizes_in_stock[0];
      return {
        text: "",
        toolCalls: [{ id: "mock-add", name: "add_to_cart", input: { slug: buyable.slug, size, colour: buyable.colours[0] } }],
        stop: "tool_use",
      };
    }
    return { text: `I found ${products.length} piece${products.length === 1 ? "" : "s"} that could work.`, toolCalls: [], stop: "done" };
  }
  return { text: "", toolCalls: [], stop: "done" };
};
