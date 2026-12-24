import { describe, expect, it } from "vitest";
import { auditHref, diffLines, valueText } from "@/features/admin/audit/format";
import { joinParagraphs, optionalCta, splitLines, splitParagraphs } from "@/features/admin/content/format";
import { settingsSchema } from "@/features/admin/settings/schemas";
import { ADMIN_SECTIONS } from "@/features/admin/roles";
import { CONTENT_BLOCKS, CONTENT_KEYS, contentImagePaths, linkSchema, parseContent } from "@/features/content/schema";

describe("content defaults", () => {
  it("every block's placeholder passes its own rules", () => {
    for (const key of CONTENT_KEYS) expect(CONTENT_BLOCKS[key].schema.safeParse(CONTENT_BLOCKS[key].fallback).success, key).toBe(true);
  });

  it("the privacy policy starts unreviewed, so the draft notice shows", () => {
    expect(CONTENT_BLOCKS.page_privacy.fallback.reviewed).toBe(false);
    expect(CONTENT_BLOCKS.page_privacy.fallback.sections.length).toBeGreaterThan(0);
  });

  it("falls back to the placeholder when stored content is unusable", () => {
    expect(parseContent("announcement", { text: "" })).toEqual({ value: CONTENT_BLOCKS.announcement.fallback, valid: false });
    expect(parseContent("announcement", { enabled: false, text: "Sale", href: "" }).valid).toBe(true);
  });
});

describe("content rules", () => {
  it("accepts site paths and https links only", () => {
    for (const ok of ["/collections/all", "/about", "https://example.com/x"]) expect(linkSchema.safeParse(ok).success, ok).toBe(true);
    for (const bad of ["//evil.example", "javascript:alert(1)", "http://example.com", "collections", "/a b"]) expect(linkSchema.safeParse(bad).success, bad).toBe(false);
  });

  it("only takes photos from the placeholders or uploaded campaign files", () => {
    const hero = structuredClone(CONTENT_BLOCKS.hero.fallback);
    hero.desktop.path = "products/x/../../secret.jpg";
    expect(CONTENT_BLOCKS.hero.schema.safeParse(hero).success).toBe(false);
    hero.desktop.path = "campaigns/abcdef0123456789.webp";
    expect(CONTENT_BLOCKS.hero.schema.safeParse(hero).success).toBe(true);
  });

  it("checks the Instagram link and handle", () => {
    const s = { ...CONTENT_BLOCKS.social.fallback, instagramUrl: "https://evil.example/x" };
    expect(CONTENT_BLOCKS.social.schema.safeParse(s).success).toBe(false);
    expect(CONTENT_BLOCKS.social.schema.safeParse({ ...CONTENT_BLOCKS.social.fallback, instagramHandle: "nohandle" }).success).toBe(false);
  });

  it("lists uploaded photos for clean-up, not placeholders", () => {
    const value = { a: { path: "campaigns/aaaaaaaa.jpg" }, b: [{ path: "/placeholders/x.svg" }, { path: "campaigns/bbbbbbbb.png" }] };
    expect(contentImagePaths(value)).toEqual(["campaigns/aaaaaaaa.jpg", "campaigns/bbbbbbbb.png"]);
  });
});

describe("editor text helpers", () => {
  it("splits paragraphs on empty lines and joins them back", () => {
    expect(splitParagraphs("One\nstill one\n\n\nTwo  \n \n")).toEqual(["One still one", "Two"]);
    expect(joinParagraphs(["One", "Two"])).toBe("One\n\nTwo");
    expect(splitLines(" Menswear,\n\nconsidered. ")).toEqual(["Menswear,", "considered."]);
  });

  it("treats an empty button as no button", () => {
    expect(optionalCta({ label: " ", href: "" })).toBeNull();
    expect(optionalCta({ label: "Shop", href: " /all " })).toEqual({ label: "Shop", href: "/all" });
  });
});

describe("settings form", () => {
  const form = { prices_include_gst: true, gst_low_rate_bp: "5", gst_high_rate_bp: "18", gst_threshold_paise: "2,500", shipping_fee_paise: "0", free_shipping_min_paise: "", return_window_days: "" };

  it("stores percentages in basis points and rupees in paise; empty means none", () => {
    expect(settingsSchema.parse(form)).toEqual({ prices_include_gst: true, gst_low_rate_bp: 500, gst_high_rate_bp: 1800, gst_threshold_paise: 250000, shipping_fee_paise: 0, free_shipping_min_paise: null, return_window_days: null });
    expect(settingsSchema.parse({ ...form, gst_low_rate_bp: "0", return_window_days: "7", free_shipping_min_paise: "1999.50" })).toMatchObject({ gst_low_rate_bp: 0, return_window_days: 7, free_shipping_min_paise: 199950 });
  });

  it("refuses impossible values", () => {
    for (const bad of [{ gst_low_rate_bp: "101" }, { gst_high_rate_bp: "2" }, { return_window_days: "0" }, { return_window_days: "400" }, { shipping_fee_paise: "" }, { free_shipping_min_paise: "abc" }]) {
      expect(settingsSchema.safeParse({ ...form, ...bad }).success, JSON.stringify(bad)).toBe(false);
    }
  });
});

describe("audit log display", () => {
  it("shows changes as old → new and other details plainly", () => {
    expect(diffLines({ price_paise: [99900, 89900], note: "Picking" })).toEqual(["price paise: 99900 → 89900", "note: Picking"]);
    expect(diffLines({ return_window_days: [null, 7] })).toEqual(["return window days: empty → 7"]);
    expect(diffLines(null)).toEqual([]);
    expect(valueText("x".repeat(100))).toHaveLength(80);
  });

  it("links entries to where they can be opened", () => {
    const id = "fa000000-0000-0000-0000-000000000001";
    expect(auditHref("order", id, null)).toBe(`/admin/orders/${id}`);
    expect(auditHref("return", "r", { order_id: id })).toBe(`/admin/orders/${id}`);
    expect(auditHref("content", "hero", null)).toBe("/admin/content/hero");
    expect(auditHref("variant", id, null)).toBeNull();
    expect(auditHref("product", "../x", null)).toBeNull();
  });

  it("puts content, settings and the audit log in the admin-only navigation", () => {
    for (const href of ["/admin/content", "/admin/settings", "/admin/audit"]) expect(ADMIN_SECTIONS.find((s) => s.href === href)?.role).toBe("admin");
  });
});
