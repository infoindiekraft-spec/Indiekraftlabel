import { z } from "zod";
import { parseRupees, parseTags, slugify } from "./format";

const optionalText = (max: number, label: string) =>
  z.string().trim().max(max, `${label} must be ${max} characters or fewer.`).transform((v) => v || null);

const rupees = (label: string) =>
  z.string().transform((v, ctx) => {
    const paise = parseRupees(v);
    if (Number.isNaN(paise)) {
      ctx.addIssue({ code: "custom", message: `Enter ${label} in rupees, like 1299 or 1299.50.` });
      return z.NEVER;
    }
    return paise;
  });

export const productSchema = z
  .object({
    name: z.string().trim().min(1, "Enter a product name.").max(160, "Keep the name to 160 characters."),
    slug: z.string().trim(),
    sku: z
      .string()
      .trim()
      .toUpperCase()
      .min(1, "Enter a SKU.")
      .max(40, "Keep the SKU to 40 characters.")
      .regex(/^[A-Z0-9][A-Z0-9-]*$/, "Use letters, numbers and hyphens only."),
    category_id: z.union([z.uuid(), z.literal("")]).transform((v) => v || null),
    description: z.string().trim().max(5000, "Keep the description to 5,000 characters."),
    material: optionalText(200, "Material"),
    care: optionalText(500, "Care"),
    tags: z.string().transform(parseTags),
    mrp_paise: rupees("the MRP"),
    price_paise: rupees("the selling price"),
    is_featured: z.boolean(),
    is_new_arrival: z.boolean(),
    is_best_seller: z.boolean(),
    seo_title: optionalText(70, "SEO title"),
    seo_description: optionalText(170, "SEO description"),
  })
  .transform((p, ctx) => {
    const slug = slugify(p.slug || p.name);
    if (!slug) ctx.addIssue({ code: "custom", path: ["slug"], message: "Enter a web address using letters or numbers." });
    return { ...p, slug };
  })
  .superRefine((p, ctx) => {
    if (p.mrp_paise != null && p.price_paise != null && p.mrp_paise < p.price_paise) {
      ctx.addIssue({ code: "custom", path: ["mrp_paise"], message: "MRP cannot be lower than the selling price." });
    }
  });

export type ProductFormValues = z.infer<typeof productSchema>;

const stock = z
  .string()
  .trim()
  .regex(/^\d{1,5}$/, "Enter a whole number of pieces (0 or more).")
  .transform(Number);

const hex = z
  .string()
  .trim()
  .transform((v) => (v ? (v.startsWith("#") ? v : `#${v}`).toLowerCase() : null))
  .refine((v) => v === null || /^#[0-9a-f]{6}$/.test(v), "Use a colour code like #3a4a2f, or leave it empty.");

export const variantSchema = z.object({
  sku: z
    .string()
    .trim()
    .toUpperCase()
    .min(1, "Enter a SKU.")
    .max(64, "Keep the SKU to 64 characters.")
    .regex(/^[A-Z0-9][A-Z0-9-]*$/, "Use letters, numbers and hyphens only."),
  size: z.string().trim().min(1, "Enter a size.").max(20, "Keep the size to 20 characters."),
  colour: z.string().trim().min(1, "Enter a colour.").max(40, "Keep the colour to 40 characters."),
  colour_hex: hex,
  price_override_paise: z.string().transform((v, ctx) => {
    const paise = parseRupees(v);
    if (Number.isNaN(paise)) {
      ctx.addIssue({ code: "custom", message: "Enter a price in rupees, or leave it empty to use the product price." });
      return z.NEVER;
    }
    return paise;
  }),
  is_active: z.boolean(),
  on_hand: stock,
});

export const newVariantsSchema = z.object({
  sizes: z
    .array(z.string().trim().min(1).max(20))
    .transform((s) => [...new Set(s)])
    .refine((s) => s.length > 0, "Choose at least one size.")
    .refine((s) => s.length <= 20, "Add at most 20 sizes at a time."),
  colour: z.string().trim().min(1, "Enter a colour.").max(40, "Keep the colour to 40 characters."),
  colour_hex: hex,
  on_hand: stock,
});

export const idSchema = z.uuid();
export const statusSchema = z.enum(["draft", "active", "archived"]);
