/*
 * Identifies an image from its bytes, not its name or declared type, and reads its pixel
 * size. Supports JPEG, PNG, WebP and AVIF. Pure; unit-tested with real file headers.
 */

export type SniffedImage = { type: "image/jpeg" | "image/png" | "image/webp" | "image/avif"; ext: "jpg" | "png" | "webp" | "avif"; width: number; height: number };

const ascii = (b: Uint8Array, at: number, len: number) => String.fromCharCode(...b.subarray(at, at + len));
const u16be = (b: Uint8Array, at: number) => (b[at] << 8) | b[at + 1];
const u32be = (b: Uint8Array, at: number) => ((b[at] << 24) >>> 0) + (b[at + 1] << 16) + (b[at + 2] << 8) + b[at + 3];
const u16le = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8);
const u24le = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8) | (b[at + 2] << 16);

function jpeg(b: Uint8Array): SniffedImage | null {
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1];
    if (marker === 0xff) {
      i++;
      continue;
    }
    // Standalone markers carry no length.
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    const length = u16be(b, i + 2);
    // SOF0–SOF15 except DHT (C4), JPG (C8) and DAC (CC) hold the frame size.
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { type: "image/jpeg", ext: "jpg", height: u16be(b, i + 5), width: u16be(b, i + 7) };
    }
    if (marker === 0xda) return null; // image data before any frame header
    i += 2 + length;
  }
  return null;
}

function png(b: Uint8Array): SniffedImage | null {
  if (b.length < 24 || ascii(b, 12, 4) !== "IHDR") return null;
  return { type: "image/png", ext: "png", width: u32be(b, 16), height: u32be(b, 20) };
}

function webp(b: Uint8Array): SniffedImage | null {
  if (b.length < 30) return null;
  const chunk = ascii(b, 12, 4);
  if (chunk === "VP8 ") {
    if (b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return null;
    return { type: "image/webp", ext: "webp", width: u16le(b, 26) & 0x3fff, height: u16le(b, 28) & 0x3fff };
  }
  if (chunk === "VP8L") {
    if (b[20] !== 0x2f) return null;
    const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24);
    return { type: "image/webp", ext: "webp", width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  if (chunk === "VP8X") {
    return { type: "image/webp", ext: "webp", width: u24le(b, 24) + 1, height: u24le(b, 27) + 1 };
  }
  return null;
}

function avif(b: Uint8Array): SniffedImage | null {
  const brand = ascii(b, 8, 4);
  if (brand !== "avif" && brand !== "avis") return null;
  // The image spatial extents ('ispe') property holds the size: 4 bytes version/flags, then
  // width and height. Take the largest, which is the main image (thumbnails are smaller).
  let best: { width: number; height: number } | null = null;
  for (let i = 12; i + 16 <= b.length && i < 64 * 1024; i++) {
    if (b[i] === 0x69 && ascii(b, i, 4) === "ispe") {
      const width = u32be(b, i + 8);
      const height = u32be(b, i + 12);
      if (!best || width * height > best.width * best.height) best = { width, height };
    }
  }
  return best ? { type: "image/avif", ext: "avif", ...best } : null;
}

/** The image type and size from the first bytes of a file (at least 64 KB for JPEG/AVIF), or null. */
export function sniffImage(bytes: Uint8Array): SniffedImage | null {
  if (bytes.length < 16) return null;
  let found: SniffedImage | null = null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) found = jpeg(bytes);
  else if (ascii(bytes, 0, 8) === "\x89PNG\r\n\x1a\n") found = png(bytes);
  else if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") found = webp(bytes);
  else if (ascii(bytes, 4, 4) === "ftyp") found = avif(bytes);
  if (!found || found.width <= 0 || found.height <= 0) return null;
  return found;
}

export const IMAGE_LIMITS = {
  maxBytes: 10 * 1024 * 1024,
  minEdge: 400,
  maxEdge: 8000,
} as const;

export type ImageProblem = "not_image" | "too_large" | "too_small" | "too_big_pixels" | "empty";

/** Why a file cannot be used as a product photo, or null when it can. */
export function imageProblem(size: number, image: SniffedImage | null): ImageProblem | null {
  if (size === 0) return "empty";
  if (size > IMAGE_LIMITS.maxBytes) return "too_large";
  if (!image) return "not_image";
  if (Math.min(image.width, image.height) < IMAGE_LIMITS.minEdge) return "too_small";
  if (Math.max(image.width, image.height) > IMAGE_LIMITS.maxEdge) return "too_big_pixels";
  return null;
}

export const IMAGE_PROBLEM_TEXT: Record<ImageProblem, string> = {
  empty: "The file is empty.",
  too_large: "The file is larger than 10 MB. Export it smaller (around 2,000 px on the long edge is plenty).",
  not_image: "This isn't a JPG, PNG, WebP or AVIF image.",
  too_small: "The photo is smaller than 400 px on a side; it would look blurry. Use a larger version.",
  too_big_pixels: "The photo is larger than 8,000 px on a side. Export it smaller.",
};
