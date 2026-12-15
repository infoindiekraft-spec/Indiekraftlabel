"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { CATALOGUE_TAG } from "@/database/catalogue";
import {
  AdminWriteError,
  addVariants,
  createProduct,
  deleteProduct,
  deleteVariant,
  getAdminProduct,
  setProductStatus,
  updateProduct,
  updateVariant,
} from "@/database/admin/products";
import { listProductObjects, removeObjects } from "@/database/admin/media";
import { fieldErrors, type FieldErrors } from "@/features/auth/schemas";
import { AdminForbiddenError, assertRole } from "../guard";
import { variantSku } from "./format";
import { idSchema, newVariantsSchema, productSchema, statusSchema, variantSchema } from "./schemas";

export type AdminFormState =
  | { status: "idle" }
  | { status: "error"; message?: string; fields?: FieldErrors }
  | { status: "saved"; message: string };

const GENERIC = "That didn't save. Please try again.";
const FORBIDDEN = "Your account can no longer make this change. Sign in again or ask an admin.";

const MESSAGES: Record<AdminWriteError["code"], { field?: string; message: string }> = {
  duplicate_slug: { field: "slug", message: "Another product already uses this web address." },
  duplicate_sku: { field: "sku", message: "Another product or variant already uses this SKU." },
  duplicate_variant: { message: "This product already has that size in that colour." },
  below_reserved: { field: "on_hand", message: "Stock can't go below what is held for unpaid orders. Try again in 30 minutes." },
  price_rule: { field: "mrp_paise", message: "MRP cannot be lower than the selling price, and a product on sale needs a price." },
  no_price: { message: "Add a selling price before putting this product on sale." },
  no_variants: { message: "Add at least one active size before putting this product on sale." },
  last_active_variant: { message: "This is the last size on sale. Unpublish the product first, or add another size." },
  not_found: { message: "This product no longer exists." },
  forbidden: { message: FORBIDDEN },
  has_orders: { message: "This product has been ordered, so it can't be deleted. Archive it instead to hide it from the store." },
};

const text = (form: FormData, key: string) => {
  const v = form.get(key);
  return typeof v === "string" ? v : "";
};
const flag = (form: FormData, key: string) => form.get(key) === "on";

function refused(e: unknown, context: string): AdminFormState {
  if (e instanceof AdminForbiddenError) return { status: "error", message: FORBIDDEN };
  if (e instanceof AdminWriteError) {
    const m = MESSAGES[e.code];
    return m.field ? { status: "error", message: m.message, fields: { [m.field]: m.message } } : { status: "error", message: m.message };
  }
  console.error(`[admin products] ${context}`, e);
  return { status: "error", message: GENERIC };
}

function changed(productId?: string) {
  updateTag(CATALOGUE_TAG);
  revalidatePath("/admin/products");
  if (productId) revalidatePath(`/admin/products/${productId}`);
}

function readProduct(form: FormData) {
  return productSchema.safeParse({
    name: text(form, "name"),
    slug: text(form, "slug"),
    sku: text(form, "sku"),
    category_id: text(form, "category_id"),
    description: text(form, "description"),
    material: text(form, "material"),
    care: text(form, "care"),
    tags: text(form, "tags"),
    mrp_paise: text(form, "mrp"),
    price_paise: text(form, "price"),
    is_featured: flag(form, "is_featured"),
    is_new_arrival: flag(form, "is_new_arrival"),
    is_best_seller: flag(form, "is_best_seller"),
    seo_title: text(form, "seo_title"),
    seo_description: text(form, "seo_description"),
  });
}

/** Renames price fields back to the form's names so errors sit under the right inputs. */
function productFieldErrors(fields: FieldErrors): FieldErrors {
  const out: FieldErrors = {};
  for (const [k, v] of Object.entries(fields)) out[k === "mrp_paise" ? "mrp" : k === "price_paise" ? "price" : k] = v;
  return out;
}

export async function saveProduct(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const id = text(form, "id");
  if (id && !idSchema.safeParse(id).success) return { status: "error", message: GENERIC };
  const parsed = readProduct(form);
  if (!parsed.success) return { status: "error", message: "Check the highlighted fields.", fields: productFieldErrors(fieldErrors(parsed.error)) };
  let createdId: string | null = null;
  try {
    await assertRole("staff");
    if (id) await updateProduct(id, parsed.data);
    else createdId = await createProduct(parsed.data);
  } catch (e) {
    const state = refused(e, "save");
    return state.status === "error" && state.fields ? { ...state, fields: productFieldErrors(state.fields) } : state;
  }
  changed(id || createdId || undefined);
  if (createdId) redirect(`/admin/products/${createdId}?created=1`);
  return { status: "saved", message: "Product saved." };
}

export async function changeProductStatus(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const id = idSchema.safeParse(text(form, "id"));
  const status = statusSchema.safeParse(text(form, "status"));
  if (!id.success || !status.success) return { status: "error", message: GENERIC };
  try {
    await assertRole("staff");
    await setProductStatus(id.data, status.data);
  } catch (e) {
    return refused(e, "status");
  }
  changed(id.data);
  const message = { active: "Published: the product is on sale.", draft: "Unpublished: the product is hidden from the store.", archived: "Archived: hidden from the store and from new orders." }[status.data];
  return { status: "saved", message };
}

export async function removeProduct(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const id = idSchema.safeParse(text(form, "id"));
  if (!id.success) return { status: "error", message: GENERIC };
  try {
    await assertRole("staff");
    const files = await listProductObjects(id.data);
    await deleteProduct(id.data);
    // The photo rows went with the product; their stored files go too.
    await removeObjects(files);
  } catch (e) {
    return refused(e, "delete");
  }
  changed();
  redirect("/admin/products?deleted=1");
}

export async function addProductVariants(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const productId = idSchema.safeParse(text(form, "product_id"));
  if (!productId.success) return { status: "error", message: GENERIC };
  const custom = text(form, "custom_sizes").split(",").map((s) => s.trim()).filter(Boolean);
  const parsed = newVariantsSchema.safeParse({
    sizes: [...form.getAll("sizes").filter((s): s is string => typeof s === "string"), ...custom],
    colour: text(form, "colour"),
    colour_hex: text(form, "colour_hex"),
    on_hand: text(form, "on_hand") || "0",
  });
  if (!parsed.success) return { status: "error", message: "Check the highlighted fields.", fields: fieldErrors(parsed.error) };
  try {
    await assertRole("staff");
    const product = await getAdminProduct(productId.data);
    if (!product) throw new AdminWriteError("not_found");
    const taken = new Set(product.product_variants.map((v) => `${v.size}|${v.colour}`.toLowerCase()));
    const rows = parsed.data.sizes
      .filter((size) => !taken.has(`${size}|${parsed.data.colour}`.toLowerCase()))
      .map((size) => ({
        sku: variantSku(product.sku, parsed.data.colour, size),
        size,
        colour: parsed.data.colour,
        colour_hex: parsed.data.colour_hex,
        price_override_paise: null,
        is_active: true,
        on_hand: parsed.data.on_hand,
      }));
    if (!rows.length) return { status: "error", message: "Those sizes already exist in this colour." };
    await addVariants(productId.data, rows);
    changed(productId.data);
    const skipped = parsed.data.sizes.length - rows.length;
    return { status: "saved", message: `Added ${rows.length} ${rows.length === 1 ? "size" : "sizes"} in ${parsed.data.colour}${skipped ? ` (${skipped} already existed)` : ""}.` };
  } catch (e) {
    return refused(e, "add variants");
  }
}

export async function saveVariant(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const productId = idSchema.safeParse(text(form, "product_id"));
  const variantId = idSchema.safeParse(text(form, "variant_id"));
  if (!productId.success || !variantId.success) return { status: "error", message: GENERIC };
  const parsed = variantSchema.safeParse({
    sku: text(form, "sku"),
    size: text(form, "size"),
    colour: text(form, "colour"),
    colour_hex: text(form, "colour_hex"),
    price_override_paise: text(form, "price_override"),
    is_active: flag(form, "is_active"),
    on_hand: text(form, "on_hand"),
  });
  if (!parsed.success) {
    const fields = fieldErrors(parsed.error);
    if (fields.price_override_paise) fields.price_override = fields.price_override_paise;
    return { status: "error", message: "Check the highlighted fields.", fields };
  }
  const { on_hand, ...variant } = parsed.data;
  try {
    await assertRole("staff");
    await updateVariant(productId.data, variantId.data, variant, on_hand);
  } catch (e) {
    return refused(e, "save variant");
  }
  changed(productId.data);
  return { status: "saved", message: `Saved ${variant.size} · ${variant.colour}.` };
}

export async function removeVariant(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const productId = idSchema.safeParse(text(form, "product_id"));
  const variantId = idSchema.safeParse(text(form, "variant_id"));
  if (!productId.success || !variantId.success) return { status: "error", message: GENERIC };
  try {
    await assertRole("staff");
    await deleteVariant(productId.data, variantId.data);
  } catch (e) {
    if (e instanceof AdminWriteError && e.code === "below_reserved") {
      return { status: "error", message: "This size is held for an unpaid order. Switch it off instead, or try again in 30 minutes." };
    }
    return refused(e, "delete variant");
  }
  changed(productId.data);
  return { status: "saved", message: "Size removed." };
}
