import { z } from "zod";
import { pages } from "./pages";

/*
 * Editable site content (P5.7): one `site_content` row per block, checked with these schemas
 * when an admin saves and again when the store reads it. Anything missing or invalid falls
 * back to the default below, so the store never breaks on bad content.
 *
 * Defaults use Indiekraft's own words (the brand-story post, the hang-tag copy and the logo tagline) and the owner's
 * product photos. Images are stored as paths: "/brand/…" files served by the app, or
 * "campaigns/…" files uploaded to Storage by an admin.
 */

const IMAGE_PATH = /^(\/(brand|placeholders)\/[a-z0-9-]+\.(svg|png|jpg|webp)|campaigns\/[A-Za-z0-9_-]{8,64}\.(jpg|png|webp|avif))$/;

const text = (label: string, max: number) =>
  z.string().trim().min(1, `Enter the ${label}.`).max(max, `Keep the ${label} to ${max} characters.`);

/** Links are paths on this site ("/collections/…") or full https:// addresses. */
export const linkSchema = z
  .string()
  .trim()
  .max(300, "Keep the link to 300 characters.")
  .refine((v) => (v.startsWith("/") && !v.startsWith("//") && !/\s/.test(v)) || /^https:\/\/[^\s/]+\.[^\s]+$/.test(v), "Use a page on this site starting with / or a full https:// link.");

export const imageSchema = z.object({
  path: z.string().regex(IMAGE_PATH, "Upload the photo again."),
  width: z.number().int().min(1).max(20000),
  height: z.number().int().min(1).max(20000),
  alt: z.string().trim().min(1, "Describe the photo for people who can't see it.").max(200, "Keep the description to 200 characters."),
});
export type ContentImage = z.infer<typeof imageSchema>;

const ctaSchema = z.object({ label: text("button text", 40), href: linkSchema });

export const announcementSchema = z.object({
  enabled: z.boolean(),
  text: text("announcement", 120),
  href: z.union([linkSchema, z.literal("")]),
});

export const heroSchema = z.object({
  eyebrow: text("small heading", 60),
  headline: z.array(z.string().trim().min(1).max(40, "Keep each headline line to 40 characters.")).min(1, "Enter the headline.").max(3, "Use at most three headline lines."),
  body: text("text", 300),
  primaryCta: ctaSchema,
  secondaryCta: ctaSchema.nullable(),
  desktop: imageSchema,
  mobile: imageSchema,
});

export const brandStorySchema = z.object({
  eyebrow: text("small heading", 60),
  title: text("title", 80),
  body: z.array(z.string().trim().min(1).max(800, "Keep each paragraph to 800 characters.")).min(1, "Write the story.").max(4, "Use at most four paragraphs."),
  cta: ctaSchema.nullable(),
  image: imageSchema,
});

export const editorialSchema = z.object({
  eyebrow: text("small heading", 60),
  title: text("title", 80),
  body: text("text", 400),
  cta: ctaSchema.nullable(),
  tall: imageSchema,
  wide: imageSchema,
});

export const socialSchema = z.object({
  instagramUrl: z.string().trim().regex(/^https:\/\/(www\.)?instagram\.com\/[A-Za-z0-9._]{1,30}\/?$/, "Use your Instagram profile link, like https://www.instagram.com/yourname/."),
  instagramHandle: z.string().trim().regex(/^@[A-Za-z0-9._]{1,30}$/, "Use your handle with @, like @yourname."),
  images: z.array(imageSchema).max(6, "Use at most six photos."),
});

export const pageSchema = z.object({
  title: text("title", 100),
  description: text("search description", 200),
  intro: z.string().trim().max(1000, "Keep the introduction to 1000 characters."),
  sections: z
    .array(
      z.object({
        heading: text("section heading", 120),
        body: z.array(z.string().trim().min(1).max(2000, "Keep each paragraph to 2000 characters.")).min(1, "Write the section's text.").max(12),
      }),
    )
    .min(1, "Add at least one section.")
    .max(30, "Use at most 30 sections."),
  /** Hides the draft notice. Only once the owner (and, for policies, a legal reviewer) has approved the wording. */
  reviewed: z.boolean(),
});

const img = (path: string, width: number, height: number, alt: string): ContentImage => ({ path, width, height, alt });

const pageDefault = (key: keyof typeof pages) => {
  const p = pages[key];
  return { title: p.title, description: p.description, intro: "intro" in p ? p.intro : "", sections: p.sections, reviewed: "reviewed" in p ? p.reviewed === true : false };
};

/** Editable pages, by their content key. `policy` pages need legal review before the notice goes. */
export const PAGE_BLOCKS = {
  page_about: { page: "about", path: "/about", label: "About", policy: false },
  page_faq: { page: "faq", path: "/faq", label: "FAQ", policy: false },
  page_shipping: { page: "shipping", path: "/shipping-policy", label: "Shipping policy", policy: true },
  page_returns: { page: "returns", path: "/return-policy", label: "Return policy", policy: true },
  page_privacy: { page: "privacy", path: "/privacy-policy", label: "Privacy policy", policy: true },
  page_terms: { page: "terms", path: "/terms", label: "Terms of service", policy: true },
} as const satisfies Record<string, { page: keyof typeof pages; path: string; label: string; policy: boolean }>;
export type PageKey = keyof typeof PAGE_BLOCKS;

export const CONTENT_BLOCKS = {
  announcement: {
    label: "Announcement bar",
    hint: "The strip above the header on every page.",
    schema: announcementSchema,
    fallback: { enabled: true, text: "New in: men's and kids' printed shirts", href: "/collections/all?flag=new" } as z.infer<typeof announcementSchema>,
  },
  hero: {
    label: "Hero",
    hint: "The full-screen campaign at the top of the homepage.",
    schema: heroSchema,
    fallback: {
      eyebrow: "Comfort Elevated",
      headline: ["Timeless design,", "everyday comfort."],
      body: "Soft, breathable printed cotton: shirts for men, and shirts, kurta sets and co-ords for kids.",
      primaryCta: { label: "Shop men", href: "/collections/men" },
      secondaryCta: { label: "Shop kids", href: "/collections/kids" },
      desktop: img("/brand/hero-desktop.jpg", 2400, 1350, "Three printed cotton kids' kurta pyjama sets in mustard, cream and teal"),
      mobile: img("/brand/hero-mobile.jpg", 1200, 1800, "Mustard floral kids' three-piece kurta set"),
    } as z.infer<typeof heroSchema>,
  },
  brand_story: {
    label: "Brand story",
    hint: "The homepage section about the label.",
    schema: brandStorySchema,
    fallback: {
      eyebrow: "Our story",
      title: "How Indiekraft was born",
      body: [
        "It started on a quiet solo trip to Jaipur to meet my best friend — just us, the city, and its colours.",
        "One afternoon, we wandered into Bapu Bazaar, where fabrics hung like pieces of art and every print carried a little piece of the city’s soul. I picked a few cotton shirts for the men in my life… simple gifts with beautiful stories woven in.",
        "When they wore them, something clicked — the comfort, the craft, the charm felt different. Real. Rare. And in that moment, I knew. If Jaipur could make me feel this way… why not share a piece of it?",
        "So here I am — bringing its prints, softness, and culture to the South, one shirt at a time.",
      ],
      cta: { label: "About Indiekraft", href: "/about" },
      image: img("/brand/brand-story.jpg", 960, 1200, "Men's blue diamond print cotton shirt on a hanger against a brick wall"),
    } as z.infer<typeof brandStorySchema>,
  },
  editorial: {
    label: "Editorial campaign",
    hint: "The homepage campaign with a tall and a wide photo.",
    schema: editorialSchema,
    fallback: {
      eyebrow: "Kurta sets",
      title: "Printed cotton for the festive days",
      body: "Kurta pyjama sets and three-piece kurta jacket sets in soft printed cotton.",
      cta: { label: "Shop kurta sets", href: "/collections/kids?category=kids-kurta-sets&category=kids-3-piece-kurta-sets" },
      tall: img("/brand/campaign-tall.jpg", 1200, 1500, "Yellow floral kids' three-piece kurta set with jacket and white pyjama"),
      wide: img("/brand/campaign-wide.jpg", 1600, 1100, "Maroon leaf motif and red ogee print kids' kurta pyjama sets"),
    } as z.infer<typeof editorialSchema>,
  },
  social: {
    label: "Instagram",
    hint: "Your Instagram link (footer, contact page) and the homepage photo grid.",
    schema: socialSchema,
    fallback: {
      instagramUrl: "https://www.instagram.com/indiekraftlabel/",
      instagramHandle: "@indiekraftlabel",
      images: [
        img("/brand/social-1.jpg", 900, 900, "Aqua beach elephants print kids' shirt"),
        img("/brand/social-2.jpg", 900, 900, "Cream folk spiral print kids' shirt"),
        img("/brand/social-3.jpg", 900, 900, "Owls and autumn trees kids' co-ord set"),
        img("/brand/social-4.jpg", 900, 900, "Pastel elephants kids' co-ord set"),
        img("/brand/social-5.jpg", 900, 900, "Red safari print kids' shirt"),
        img("/brand/social-6.jpg", 900, 900, "Maroon tiger and fern kids' co-ord set"),
      ],
    } as z.infer<typeof socialSchema>,
  },
  ...(Object.fromEntries(
    Object.entries(PAGE_BLOCKS).map(([key, b]) => [
      key,
      { label: b.label, hint: `The ${b.path} page.`, schema: pageSchema, fallback: pageDefault(b.page) as z.infer<typeof pageSchema> },
    ]),
  ) as Record<PageKey, { label: string; hint: string; schema: typeof pageSchema; fallback: z.infer<typeof pageSchema> }>),
};

export type ContentKey = keyof typeof CONTENT_BLOCKS;
export type ContentOf<K extends ContentKey> = (typeof CONTENT_BLOCKS)[K]["fallback"];
export type PageContent = z.infer<typeof pageSchema>;

export const CONTENT_KEYS = Object.keys(CONTENT_BLOCKS) as ContentKey[];
export const isContentKey = (k: string): k is ContentKey => (CONTENT_KEYS as string[]).includes(k);
export const isPageKey = (k: string): k is PageKey => k in PAGE_BLOCKS;

/** Checks stored data for a block; anything unusable gives the default. */
export function parseContent<K extends ContentKey>(key: K, data: unknown): { value: ContentOf<K>; valid: boolean } {
  const parsed = CONTENT_BLOCKS[key].schema.safeParse(data);
  return parsed.success ? { value: parsed.data as ContentOf<K>, valid: true } : { value: CONTENT_BLOCKS[key].fallback as ContentOf<K>, valid: false };
}

/** Every Storage path a block uses, for clean-up when photos are replaced. */
export function contentImagePaths(value: unknown): string[] {
  const found: string[] = [];
  const walk = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") {
      for (const [k, x] of Object.entries(v)) {
        if (k === "path" && typeof x === "string" && x.startsWith("campaigns/")) found.push(x);
        else walk(x);
      }
    }
  };
  walk(value);
  return found;
}
