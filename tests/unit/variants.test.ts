import { describe, expect, it } from "vitest";
import { SAMPLE_PRODUCTS } from "@/database/catalogue/sample-data";
import { colourOptions, defaultColour, selectionStatus, sizeOptions } from "@/lib/variants";

const bySlug = (slug: string) => SAMPLE_PRODUCTS.find((p) => p.slug === slug)!;

describe("variant selection", () => {
  const overshirt = bySlug("sample-overshirt"); // Olive/XL and Black/S sold out

  it("requires colour then size before adding", () => {
    expect(selectionStatus(overshirt, { colour: null, size: null }).kind).toBe("need-colour");
    expect(selectionStatus(overshirt, { colour: "Olive", size: null }).kind).toBe("need-size");
  });

  it("refuses sold-out variants and accepts available ones", () => {
    expect(selectionStatus(overshirt, { colour: "Olive", size: "XL" }).kind).toBe("unavailable");
    expect(selectionStatus(overshirt, { colour: "Black", size: "XL" }).kind).toBe("ok");
  });

  it("reports stock per colour, not across colours", () => {
    const olive = sizeOptions(overshirt, "Olive");
    expect(olive.find((s) => s.size === "XL")?.available).toBe(0);
    const black = sizeOptions(overshirt, "Black");
    expect(black.find((s) => s.size === "XL")?.available).toBe(5);
  });

  it("flags low stock", () => {
    const jacket = bySlug("sample-chore-jacket"); // Navy/M has 1
    const s = selectionStatus(jacket, { colour: "Navy", size: "M" });
    expect(s.kind === "ok" && s.lowStock).toBe(true);
  });

  it("blocks unpriced products", () => {
    const polo = bySlug("sample-knit-polo");
    expect(selectionStatus(polo, { colour: "Black", size: "M" }).kind).toBe("unpriced");
  });

  it("preselects an in-stock colour", () => {
    expect(defaultColour(overshirt)).toBe("Olive");
    expect(colourOptions(bySlug("sample-knit-polo"))[0].inStock).toBe(false);
  });
});
