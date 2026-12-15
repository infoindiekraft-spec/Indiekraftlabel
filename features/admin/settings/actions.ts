"use server";

import { revalidatePath } from "next/cache";
import { setRole, SettingsError, updateStoreSettings } from "@/database/admin/settings";
import { AdminForbiddenError, assertRole } from "../guard";
import type { AdminFormState } from "../products/actions";
import { roleSchema, settingsSchema } from "./schemas";

const GENERIC = "That didn't work. Please try again.";
const FORBIDDEN = "Only admins can do this. Sign in again or ask an admin.";
const text = (form: FormData, key: string) => {
  const v = form.get(key);
  return typeof v === "string" ? v : "";
};

export async function saveSettings(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const parsed = settingsSchema.safeParse({
    prices_include_gst: form.get("prices_include_gst") === "on",
    gst_low_rate_bp: text(form, "gst_low_rate"),
    gst_high_rate_bp: text(form, "gst_high_rate"),
    gst_threshold_paise: text(form, "gst_threshold"),
    shipping_fee_paise: text(form, "shipping_fee"),
    free_shipping_min_paise: text(form, "free_shipping_min"),
    return_window_days: text(form, "return_window_days"),
  });
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const i of parsed.error.issues) fields[String(i.path[0])] ??= i.message;
    return { status: "error", message: "Check the highlighted fields.", fields };
  }
  try {
    await assertRole("admin");
    if (!(await updateStoreSettings(parsed.data))) return { status: "error", message: FORBIDDEN };
  } catch (e) {
    if (e instanceof AdminForbiddenError) return { status: "error", message: FORBIDDEN };
    console.error("[admin settings] save", e);
    return { status: "error", message: GENERIC };
  }
  revalidatePath("/admin/settings");
  revalidatePath("/cart");
  revalidatePath("/checkout");
  return { status: "saved", message: "Settings saved. New carts and orders use them now; orders already placed keep their amounts." };
}

const ROLE_MESSAGES: Record<SettingsError["code"], string> = {
  forbidden: FORBIDDEN,
  not_found: "No account uses that email. Ask them to sign up (and confirm their email) first.",
  own_admin: "You can't remove your own admin role. Ask another admin.",
  last_admin: "The store needs at least one admin.",
};

export async function changeRole(_prev: AdminFormState, form: FormData): Promise<AdminFormState> {
  const parsed = roleSchema.safeParse({ email: text(form, "email"), role: text(form, "role") });
  const grant = text(form, "change") !== "remove";
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message ?? GENERIC, fields: { email: parsed.error.issues[0]?.message ?? GENERIC } };
  try {
    await assertRole("admin");
    await setRole(parsed.data.email, parsed.data.role, grant);
  } catch (e) {
    if (e instanceof AdminForbiddenError) return { status: "error", message: FORBIDDEN };
    if (e instanceof SettingsError) return { status: "error", message: ROLE_MESSAGES[e.code] };
    console.error("[admin settings] role", e);
    return { status: "error", message: GENERIC };
  }
  revalidatePath("/admin/settings");
  return { status: "saved", message: grant ? `${parsed.data.email} is now ${parsed.data.role}. It applies at once.` : `${parsed.data.email} is no longer ${parsed.data.role}.` };
}
