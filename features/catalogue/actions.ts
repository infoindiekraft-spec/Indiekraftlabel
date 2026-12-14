"use server";

import { z } from "zod";
import { getProductsBySlugs } from "@/database/catalogue";
import type { Product } from "@/types/catalogue";

const slugs = z.array(z.string().regex(/^[a-z0-9-]{1,120}$/)).max(12);

/** Fresh product data for client-kept slug lists (recently viewed, wishlist). */
export async function fetchProductsBySlugs(input: unknown): Promise<Product[]> {
  const parsed = slugs.safeParse(input);
  if (!parsed.success) return [];
  return getProductsBySlugs(parsed.data);
}
