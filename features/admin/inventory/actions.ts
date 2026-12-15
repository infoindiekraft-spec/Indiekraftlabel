"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { CATALOGUE_TAG } from "@/database/catalogue";
import { setStockLevels } from "@/database/admin/inventory";
import { AdminWriteError } from "@/database/admin/products";
import { AdminForbiddenError, assertRole } from "../guard";
import type { AdminFormState } from "../products/actions";
import { idSchema } from "../products/schemas";

const count = (label: string) =>
  z
    .string()
    .trim()
    .regex(/^\d{1,6}$/, `Enter ${label} as a whole number from 0 to 999999.`)
    .transform(Number);

const stockSchema = z.object({ on_hand: count("the stock"), low_stock_threshold: count("the alert level") });

export async function saveStockLevels(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const variantId = idSchema.safeParse(form.get("variant_id"));
  const parsed = stockSchema.safeParse({ on_hand: form.get("on_hand") ?? "", low_stock_threshold: form.get("low_stock_threshold") ?? "" });
  if (!variantId.success) return { status: "error", message: "That didn't save. Please try again." };
  if (!parsed.success) {
    const fields = Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message]));
    return { status: "error", message: Object.values(fields)[0], fields };
  }
  try {
    await assertRole("staff");
    await setStockLevels(variantId.data, parsed.data.on_hand, parsed.data.low_stock_threshold);
  } catch (e) {
    if (e instanceof AdminForbiddenError) return { status: "error", message: "Your account can no longer make this change. Sign in again or ask an admin." };
    if (e instanceof AdminWriteError && e.code === "below_reserved") {
      const message = "Stock can't go below what is held for unpaid orders. Try again in 30 minutes.";
      return { status: "error", message, fields: { on_hand: message } };
    }
    if (e instanceof AdminWriteError && e.code === "not_found") return { status: "error", message: "This size no longer exists. Reload the page." };
    console.error("[admin inventory] save", e);
    return { status: "error", message: "That didn't save. Please try again." };
  }
  updateTag(CATALOGUE_TAG);
  revalidatePath("/admin/inventory");
  revalidatePath("/admin");
  return { status: "saved", message: "Saved." };
}
