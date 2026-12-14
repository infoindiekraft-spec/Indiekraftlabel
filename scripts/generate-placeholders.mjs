// Generates clearly labelled SVG placeholders in public/placeholders/.
// These stand in for real Indiekraft photography and must be replaced.
// Run: node scripts/generate-placeholders.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const OUT = join(process.cwd(), "public", "placeholders");
mkdirSync(OUT, { recursive: true });

const TONES = [
  ["#E4DED3", "#CFC6B6"],
  ["#D9D4CB", "#BDB5A8"],
  ["#E8E2D6", "#D3C3AE"],
  ["#DCD9D2", "#B9B6AE"],
];

function svg({ w, h, title, tone = 0, shape = "none" }) {
  const [bg, fg] = TONES[tone % TONES.length];
  const cx = w / 2;
  const s = Math.min(w, h);
  let figure = "";
  if (shape === "garment") {
    // Simple abstract garment silhouette so product cards read as products.
    const top = h * 0.2;
    const sw = s * 0.62;
    figure = `<path fill="${fg}" d="M ${cx - sw / 2} ${top + s * 0.08}
      L ${cx - sw * 0.18} ${top} L ${cx + sw * 0.18} ${top} L ${cx + sw / 2} ${top + s * 0.08}
      L ${cx + sw * 0.44} ${top + s * 0.3} L ${cx + sw * 0.3} ${top + s * 0.26}
      L ${cx + sw * 0.3} ${h * 0.82} L ${cx - sw * 0.3} ${h * 0.82}
      L ${cx - sw * 0.3} ${top + s * 0.26} L ${cx - sw * 0.44} ${top + s * 0.3} Z"/>`;
  } else if (shape === "figure") {
    figure = `<circle cx="${cx}" cy="${h * 0.3}" r="${s * 0.08}" fill="${fg}"/>
      <rect x="${cx - s * 0.16}" y="${h * 0.4}" width="${s * 0.32}" height="${h * 0.6}" fill="${fg}"/>`;
  }
  const fs = Math.max(11, Math.round(s * 0.032));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Placeholder: ${title}">
  <rect width="${w}" height="${h}" fill="${bg}"/>
  ${figure}
  <g font-family="Helvetica, Arial, sans-serif" fill="#5C5852" text-anchor="middle">
    <text x="${cx}" y="${h - fs * 3.2}" font-size="${fs}" letter-spacing="2">REPLACE WITH INDIEKRAFT ASSET</text>
    <text x="${cx}" y="${h - fs * 1.6}" font-size="${fs * 0.85}">${title}</text>
  </g>
</svg>
`;
}

const files = [];
const add = (name, opts) => files.push([name, svg(opts)]);

for (let i = 1; i <= 8; i++) {
  add(`product-${i}-a.svg`, { w: 1200, h: 1500, title: `Sample product ${i} — front`, tone: i, shape: "garment" });
  add(`product-${i}-b.svg`, { w: 1200, h: 1500, title: `Sample product ${i} — detail`, tone: i + 1, shape: "figure" });
}
add("hero-desktop.svg", { w: 2400, h: 1350, title: "Hero campaign image (landscape)", tone: 0, shape: "figure" });
add("hero-mobile.svg", { w: 1200, h: 1800, title: "Hero campaign image (portrait)", tone: 0, shape: "figure" });
add("campaign-1.svg", { w: 1600, h: 2000, title: "Editorial campaign image 1", tone: 1, shape: "figure" });
add("campaign-2.svg", { w: 1600, h: 1100, title: "Editorial campaign image 2", tone: 2, shape: "figure" });
add("brand-story.svg", { w: 1400, h: 1750, title: "Brand story image", tone: 3, shape: "figure" });
for (let i = 1; i <= 3; i++) {
  add(`collection-${i}.svg`, { w: 1600, h: 1000, title: `Collection banner ${i}`, tone: i, shape: "figure" });
}
for (const [i, c] of ["shirts", "t-shirts", "trousers", "outerwear"].entries()) {
  add(`category-${c}.svg`, { w: 1000, h: 1250, title: `Category image: ${c}`, tone: i, shape: "garment" });
}
for (let i = 1; i <= 6; i++) {
  add(`social-${i}.svg`, { w: 1000, h: 1000, title: `Social post ${i}`, tone: i, shape: i % 2 ? "figure" : "garment" });
}

for (const [name, content] of files) writeFileSync(join(OUT, name), content);
console.log(`Wrote ${files.length} placeholders to ${OUT}`);
