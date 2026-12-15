"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  createAddress,
  deleteAddress,
  setDefaultAddress,
  updateAddress,
  updateProfile,
  MAX_ADDRESSES,
} from "@/database/account";
import { fieldErrors, newPasswordSchema, type FieldErrors } from "@/features/auth/schemas";
import { getCurrentUser, requireUser } from "@/features/auth/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { addressSchema, idSchema, profileSchema } from "./schemas";

export type FormState =
  | { status: "idle" }
  | { status: "error"; message?: string; fields?: FieldErrors }
  | { status: "saved"; message: string };

const GENERIC = "Something went wrong. Please try again.";

function text(form: FormData, key: string): string {
  const v = form.get(key);
  return typeof v === "string" ? v : "";
}

export async function saveProfile(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return { status: "error", message: "Your session has ended. Please sign in again." };
  const parsed = profileSchema.safeParse({
    full_name: text(form, "full_name"),
    phone: text(form, "phone"),
    marketing_opt_in: form.get("marketing_opt_in") === "on",
  });
  if (!parsed.success) return { status: "error", fields: fieldErrors(parsed.error) };
  try {
    await updateProfile(user.id, parsed.data);
  } catch (e) {
    console.error("[account] save profile", e);
    return { status: "error", message: GENERIC };
  }
  revalidatePath("/account", "layout");
  return { status: "saved", message: "Profile saved." };
}

export async function changePassword(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = newPasswordSchema.safeParse({ password: text(form, "password"), confirm: text(form, "confirm") });
  if (!parsed.success) return { status: "error", fields: fieldErrors(parsed.error) };
  const supabase = await getServerSupabase();
  const user = await getCurrentUser();
  if (!supabase || !user) return { status: "error", message: "Your session has ended. Please sign in again." };
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") return { status: "error", fields: { password: "Choose a different password." } };
    if (error.code === "weak_password") return { status: "error", fields: { password: "Choose a stronger password." } };
    if (error.code === "reauthentication_needed") {
      return { status: "error", message: "For your security, sign out and sign in again before changing your password." };
    }
    console.error("[account] change password", error.code, error.status);
    return { status: "error", message: GENERIC };
  }
  return { status: "saved", message: "Password updated." };
}

function parseAddress(form: FormData) {
  return addressSchema.safeParse({
    name: text(form, "name"),
    phone: text(form, "phone"),
    line1: text(form, "line1"),
    line2: text(form, "line2"),
    landmark: text(form, "landmark"),
    city: text(form, "city"),
    state: text(form, "state"),
    pincode: text(form, "pincode"),
    is_default: form.get("is_default") === "on",
  });
}

export async function saveAddress(_prev: FormState, form: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return { status: "error", message: "Your session has ended. Please sign in again." };
  const parsed = parseAddress(form);
  if (!parsed.success) return { status: "error", fields: fieldErrors(parsed.error) };
  const rawId = text(form, "id");
  try {
    if (rawId) {
      const id = idSchema.safeParse(rawId);
      if (!id.success || !(await updateAddress(user.id, id.data, parsed.data))) {
        return { status: "error", message: "That address no longer exists." };
      }
    } else if ((await createAddress(user.id, parsed.data)) === "limit") {
      return { status: "error", message: `You can save up to ${MAX_ADDRESSES} addresses. Remove one first.` };
    }
  } catch (e) {
    console.error("[account] save address", e);
    return { status: "error", message: GENERIC };
  }
  revalidatePath("/account/addresses");
  redirect("/account/addresses?saved=1");
}

export async function removeAddress(form: FormData): Promise<void> {
  const user = await requireUser("/account/addresses");
  const id = idSchema.safeParse(form.get("id"));
  let failed = !id.success;
  if (id.success) {
    try {
      await deleteAddress(user.id, id.data);
    } catch (e) {
      console.error("[account] delete address", e);
      failed = true;
    }
  }
  revalidatePath("/account/addresses");
  if (failed) redirect("/account/addresses?error=1");
}

export async function makeDefaultAddress(form: FormData): Promise<void> {
  const user = await requireUser("/account/addresses");
  const id = idSchema.safeParse(form.get("id"));
  let failed = !id.success;
  if (id.success) {
    try {
      await setDefaultAddress(user.id, id.data);
    } catch (e) {
      console.error("[account] default address", e);
      failed = true;
    }
  }
  revalidatePath("/account/addresses");
  if (failed) redirect("/account/addresses?error=1");
}
