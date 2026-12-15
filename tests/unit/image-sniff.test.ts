import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { imageProblem, sniffImage } from "@/lib/image-sniff";

// Real files written by Pillow (tests/unit/fixtures/image-headers.json, base64).
const fixtures = JSON.parse(readFileSync("tests/unit/fixtures/image-headers.json", "utf8")) as Record<string, string>;
const file = (name: string) => new Uint8Array(Buffer.from(fixtures[name], "base64"));

describe("sniffImage", () => {
  it.each([
    ["jpg", "image/jpeg", 1200, 1600],
    ["jpg_exif", "image/jpeg", 900, 1200],
    ["png", "image/png", 800, 600],
    ["webp", "image/webp", 1024, 768],
    ["webp_lossless", "image/webp", 640, 480],
    ["webp_alpha", "image/webp", 500, 700],
    ["avif", "image/avif", 1000, 1250],
  ])("reads %s", (name, type, width, height) => {
    expect(sniffImage(file(name))).toMatchObject({ type, width, height });
  });

  it("ignores names and declared types: only the bytes count", () => {
    const html = new TextEncoder().encode("<!doctype html><script>alert(1)</script>".padEnd(64, " "));
    expect(sniffImage(html)).toBeNull();
    const svg = new TextEncoder().encode(`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="900"></svg>`);
    expect(sniffImage(svg)).toBeNull();
    const pdf = new TextEncoder().encode("%PDF-1.7\n".padEnd(64, "x"));
    expect(sniffImage(pdf)).toBeNull();
  });

  it("refuses truncated or corrupted headers", () => {
    expect(sniffImage(file("png").subarray(0, 12))).toBeNull();
    const broken = file("jpg").slice();
    broken[2] = 0x00;
    expect(sniffImage(broken)).toBeNull();
    const gif = new TextEncoder().encode("GIF89a".padEnd(32, "\0"));
    expect(sniffImage(gif)).toBeNull();
  });
});

describe("imageProblem", () => {
  it("accepts a normal product photo", () => {
    expect(imageProblem(500_000, sniffImage(file("jpg")))).toBeNull();
  });

  it("explains what is wrong", () => {
    expect(imageProblem(0, null)).toBe("empty");
    expect(imageProblem(11 * 1024 * 1024, sniffImage(file("jpg")))).toBe("too_large");
    expect(imageProblem(100, null)).toBe("not_image");
    expect(imageProblem(148, sniffImage(file("png_small")))).toBe("too_small");
    expect(imageProblem(1000, { type: "image/png", ext: "png", width: 9000, height: 1000 })).toBe("too_big_pixels");
  });
});
