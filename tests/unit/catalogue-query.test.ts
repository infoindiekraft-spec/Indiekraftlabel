import { describe, expect, it } from "vitest";
import { facetsFor, queryProducts } from "@/database/catalogue/query";
import { SAMPLE_PRODUCTS } from "@/database/catalogue/sample-data";
import { isInStock, sortSizes } from "@/lib/catalogue";

const names = (q: Parameters<typeof queryProducts>[1]) =>
  queryProducts(SAMPLE_PRODUCTS, { pageSize: 48, ...q }).items.map((p) => p.name);

describe("queryProducts", () => {
  it("filters by collection and category", () => {
    expect(names({ collection: "sample-collection-two" })).toEqual(
      expect.arrayContaining(["Sample Heavyweight Tee", "Sample Chore Jacket", "Sample Linen Shirt"]),
    );
    expect(names({ categories: ["trousers"] }).sort()).toEqual(["Sample Pleated Trouser", "Sample Relaxed Chino"]);
  });

  it("matches size, colour and stock on the same variant", () => {
    // Overshirt: Olive/XL is sold out, Black/XL is in stock.
    expect(names({ sizes: ["XL"], colours: ["Olive"], inStockOnly: true })).not.toContain("Sample Overshirt");
    expect(names({ sizes: ["XL"], colours: ["Black"], inStockOnly: true })).toContain("Sample Overshirt");
  });

  it("excludes sold-out products when only in-stock is asked", () => {
    expect(names({ inStockOnly: true })).not.toContain("Sample Knit Polo");
    expect(names({})).toContain("Sample Knit Polo");
  });

  it("filters by price range and drops unpriced products from price filters", () => {
    const result = names({ minPrice: 200000, maxPrice: 250000 });
    expect(result.sort()).toEqual(["Sample Linen Shirt", "Sample Overshirt", "Sample Relaxed Chino"]);
    expect(result).not.toContain("Sample Knit Polo");
  });

  it("sorts by price with unpriced products last", () => {
    const asc = queryProducts(SAMPLE_PRODUCTS, { sort: "price-asc", pageSize: 48 }).items;
    expect(asc[0].name).toBe("Sample Heavyweight Tee");
    expect(asc.at(-1)?.price).toBeNull();
    const desc = queryProducts(SAMPLE_PRODUCTS, { sort: "price-desc", pageSize: 48 }).items;
    expect(desc[0].name).toBe("Sample Chore Jacket");
    expect(desc.at(-1)?.price).toBeNull();
  });

  it("searches across name, tags and colours", () => {
    expect(names({ search: "linen" })).toEqual(["Sample Linen Shirt"]);
    expect(names({ search: "navy jacket" })).toEqual(["Sample Chore Jacket"]);
  });

  it("paginates and clamps out-of-range pages", () => {
    const p1 = queryProducts(SAMPLE_PRODUCTS, { pageSize: 3, page: 1 });
    expect(p1.items).toHaveLength(3);
    expect(p1.pageCount).toBe(3);
    const last = queryProducts(SAMPLE_PRODUCTS, { pageSize: 3, page: 99 });
    expect(last.page).toBe(3);
    expect(last.items).toHaveLength(2);
  });
});

describe("helpers", () => {
  it("orders sizes in garment order", () => {
    expect(sortSizes(["XL", "S", "32", "M", "28"])).toEqual(["S", "M", "XL", "28", "32"]);
  });

  it("knows when a product is sold out", () => {
    const polo = SAMPLE_PRODUCTS.find((p) => p.name === "Sample Knit Polo")!;
    expect(isInStock(polo)).toBe(false);
  });

  it("builds facets from the products in scope", () => {
    const f = facetsFor(SAMPLE_PRODUCTS, new Map([["shirts", "Shirts"]]));
    expect(f.sizes.slice(0, 3)).toEqual(["S", "M", "L"]);
    expect(f.priceRange).toEqual({ min: 99000, max: 399000 });
    expect(f.categories.find((c) => c.slug === "shirts")?.name).toBe("Shirts");
  });
});
