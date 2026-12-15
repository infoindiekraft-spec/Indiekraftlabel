import { z } from "zod";
import { slugify } from "../products/format";

const optionalText = (max: number, label: string) =>
  z.string().trim().max(max, `${label} must be ${max} characters or fewer.`).transform((v) => v || null);

export const collectionSchema = z
  .object({
    name: z.string().trim().min(1, "Enter a collection name.").max(120, "Keep the name to 120 characters."),
    slug: z.string().trim(),
    description: z.string().trim().max(2000, "Keep the description to 2,000 characters."),
    is_visible: z.boolean(),
    sort_order: z
      .string()
      .trim()
      .transform((v, ctx) => {
        if (v === "") return 0;
        const n = Number(v);
        if (!Number.isInteger(n) || n < 0 || n > 9999) {
          ctx.addIssue({ code: "custom", message: "Enter a whole number from 0 to 9999." });
          return z.NEVER;
        }
        return n;
      }),
    seo_title: optionalText(70, "SEO title"),
    seo_description: optionalText(170, "SEO description"),
  })
  .transform((c, ctx) => {
    const slug = slugify(c.slug || c.name);
    if (!slug) ctx.addIssue({ code: "custom", path: ["slug"], message: "Enter a web address using letters or numbers." });
    if (slug === "all") ctx.addIssue({ code: "custom", path: ["slug"], message: "\"all\" is used by the store. Choose another web address." });
    return { ...c, slug };
  });

export type CollectionFormValues = z.infer<typeof collectionSchema>;
