"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { CouponWriteError, createCoupon, deleteCoupon, updateCoupon } from "@/database/admin/coupons";
import { fieldErrors } from "@/features/auth/schemas";
import { AdminForbiddenError, assertRole } from "../guard";
import type { AdminFormState } from "../products/actions";
import { idSchema } from "../products/schemas";
import { couponSchema } from "./schemas";

const GENERIC = "That didn't save. Please try again.";
const MESSAGES: Record<CouponWriteError["code"], { field?: string; message: string }> = {
  duplicate_code: { field: "code", message: "Another coupon already uses this code." },
  used: { message: "This coupon has been used, so it can't be deleted. Switch it off instead." },
  not_found: { message: "This coupon no longer exists." },
  forbidden: { message: "Only admins can change coupons." },
};

function refused(e: unknown, context: string): AdminFormState {
  if (e instanceof AdminForbiddenError) return { status: "error", message: MESSAGES.forbidden.message };
  if (e instanceof CouponWriteError) {
    const m = MESSAGES[e.code];
    return m.field ? { status: "error", message: m.message, fields: { [m.field]: m.message } } : { status: "error", message: m.message };
  }
  console.error(`[admin coupons] ${context}`, e);
  return { status: "error", message: GENERIC };
}

const text = (form: FormData, key: string) => {
  const v = form.get(key);
  return typeof v === "string" ? v : "";
};

export async function saveCoupon(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const id = text(form, "id");
  if (id && !idSchema.safeParse(id).success) return { status: "error", message: GENERIC };
  const parsed = couponSchema.safeParse({
    code: text(form, "code"),
    description: text(form, "description"),
    discount_type: text(form, "discount_type"),
    value: text(form, "value"),
    max_discount_paise: text(form, "max_discount"),
    min_cart_paise: text(form, "min_cart"),
    starts_at: text(form, "starts_at"),
    expires_at: text(form, "expires_at"),
    usage_limit_total: text(form, "usage_limit_total"),
    usage_limit_per_customer: text(form, "usage_limit_per_customer"),
    is_active: form.get("is_active") === "on",
  });
  if (!parsed.success) {
    const fields = fieldErrors(parsed.error);
    if (fields.max_discount_paise) fields.max_discount = fields.max_discount_paise;
    if (fields.min_cart_paise) fields.min_cart = fields.min_cart_paise;
    return { status: "error", message: "Check the highlighted fields.", fields };
  }
  let createdId: string | null = null;
  try {
    await assertRole("admin");
    if (id) await updateCoupon(id, parsed.data);
    else createdId = await createCoupon(parsed.data);
  } catch (e) {
    return refused(e, "save");
  }
  revalidatePath("/admin/coupons");
  if (createdId) redirect(`/admin/coupons?created=${encodeURIComponent(parsed.data.code)}`);
  revalidatePath(`/admin/coupons/${id}`);
  return { status: "saved", message: "Coupon saved." };
}

export async function removeCoupon(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const id = idSchema.safeParse(text(form, "id"));
  if (!id.success) return { status: "error", message: GENERIC };
  try {
    await assertRole("admin");
    await deleteCoupon(id.data);
  } catch (e) {
    return refused(e, "delete");
  }
  revalidatePath("/admin/coupons");
  redirect("/admin/coupons?deleted=1");
}
