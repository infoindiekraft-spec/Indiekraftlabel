import { describe, expect, it } from "vitest";
import { activeFilterCount, parseProductQuery, toSearchString } from "@/features/catalogue/search-params";

describe("parseProductQuery", () => {
  it("parses repeated and comma-separated lists", () => {
    const q = parseProductQuery({ size: ["S", "M,L"], colour: "Black", category: "shirts" });
    expect(q.sizes).toEqual(["S", "M", "L"]);
    expect(q.colours).toEqual(["Black"]);
    expect(q.categories).toEqual(["shirts"]);
  });

  it("converts rupees to paise and ignores junk", () => {
    expect(parseProductQuery({ min: "500", max: "2000" })).toMatchObject({ minPrice: 50000, maxPrice: 200000 });
    const junk = parseProductQuery({ min: "abc", max: "-5", sort: "drop table", page: "0", flag: "x" });
    expect(junk.minPrice).toBeUndefined();
    expect(junk.maxPrice).toBeUndefined();
    expect(junk.sort).toBe("recommended");
    expect(junk.page).toBe(1);
    expect(junk.flag).toBeUndefined();
  });

  it("caps list length and value length", () => {
    const q = parseProductQuery({ size: Array.from({ length: 50 }, (_, i) => `S${i}`), colour: "x".repeat(41) });
    expect(q.sizes).toHaveLength(20);
    expect(q.colours).toEqual([]);
  });

  it("round-trips through toSearchString", () => {
    const raw = { category: "trousers", size: "32", min: "1000", stock: "1", sort: "price-asc", page: "2" };
    const q = parseProductQuery(raw);
    expect(parseProductQuery(Object.fromEntries(new URLSearchParams(toSearchString(q))))).toEqual(q);
    expect(toSearchString(q, { page: 1 })).not.toContain("page=");
  });

  it("counts active filters but not sort or page", () => {
    expect(activeFilterCount(parseProductQuery({ size: "S,M", stock: "1", sort: "newest", page: "3" }))).toBe(3);
  });
});
