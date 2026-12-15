"use server";

import { redirect } from "next/navigation";
import { mergeGuestCartInto } from "@/features/cart/session";
import { getServerSupabase } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/safe-redirect";
import { authOrigin } from "./origin";
import {
  emailOnlySchema,
  fieldErrors,
  loginSchema,
  newPasswordSchema,
  signupSchema,
  type FieldErrors,
} from "./schemas";

export type AuthFormState =
  | { status: "idle" }
  | { status: "error"; message?: string; fields?: FieldErrors; email?: string; unverified?: boolean }
  | { status: "sent"; email: string; message: string };

const NOT_CONFIGURED: AuthFormState = {
  status: "error",
  message: "Accounts are not available yet. You can still browse and add items to your bag.",
};

const GENERIC_FAILURE = "Something went wrong. Please try again in a moment.";

function text(form: FormData, key: string): string | undefined {
  const value = form.get(key);
  return typeof value === "string" ? value : undefined;
}

export async function signIn(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const parsed = loginSchema.safeParse({
    email: text(form, "email"),
    password: text(form, "password"),
    next: text(form, "next"),
  });
  if (!parsed.success) {
    return { status: "error", fields: fieldErrors(parsed.error), email: text(form, "email") };
  }
  const supabase = await getServerSupabase();
  if (!supabase) return NOT_CONFIGURED;

  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error) {
    if (error.code === "email_not_confirmed") {
      return {
        status: "error",
        email: parsed.data.email,
        unverified: true,
        message: "Please confirm your email first. Check your inbox for the link, or send it again.",
      };
    }
    if (error.code === "invalid_credentials") {
      return { status: "error", email: parsed.data.email, message: "Email or password is incorrect." };
    }
    if (error.status === 429) {
      return { status: "error", email: parsed.data.email, message: "Too many attempts. Please wait a few minutes." };
    }
    console.error("[auth] sign in failed", error.code, error.status);
    return { status: "error", email: parsed.data.email, message: GENERIC_FAILURE };
  }
  if (data.user) await mergeGuestCartInto(data.user.id);
  redirect(safeNextPath(parsed.data.next, "/account"));
}

export async function signUp(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const parsed = signupSchema.safeParse({
    fullName: text(form, "fullName") || undefined,
    email: text(form, "email"),
    password: text(form, "password"),
  });
  if (!parsed.success) {
    return { status: "error", fields: fieldErrors(parsed.error), email: text(form, "email") };
  }
  const supabase = await getServerSupabase();
  if (!supabase) return NOT_CONFIGURED;

  const { error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${await authOrigin()}/auth/confirm`,
      data: parsed.data.fullName ? { full_name: parsed.data.fullName } : undefined,
    },
  });
  if (error) {
    if (error.code === "weak_password") {
      return { status: "error", email: parsed.data.email, fields: { password: "Choose a stronger password." } };
    }
    if (error.status === 429) {
      return { status: "error", email: parsed.data.email, message: "Too many attempts. Please wait a few minutes." };
    }
    console.error("[auth] sign up failed", error.code, error.status);
    return { status: "error", email: parsed.data.email, message: GENERIC_FAILURE };
  }
  // Same message whether or not the email already has an account (no account enumeration).
  return {
    status: "sent",
    email: parsed.data.email,
    message: "Check your inbox. We sent a link to confirm your email address.",
  };
}

export async function resendVerification(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const parsed = emailOnlySchema.safeParse({ email: text(form, "email") });
  if (!parsed.success) return { status: "error", fields: fieldErrors(parsed.error) };
  const supabase = await getServerSupabase();
  if (!supabase) return NOT_CONFIGURED;

  const { error } = await supabase.auth.resend({
    type: "signup",
    email: parsed.data.email,
    options: { emailRedirectTo: `${await authOrigin()}/auth/confirm` },
  });
  if (error && error.status === 429) {
    return { status: "error", email: parsed.data.email, message: "Please wait a minute before asking again." };
  }
  if (error) console.error("[auth] resend failed", error.code, error.status);
  return {
    status: "sent",
    email: parsed.data.email,
    message: "If that email is waiting for confirmation, a new link is on its way.",
  };
}

export async function requestPasswordReset(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const parsed = emailOnlySchema.safeParse({ email: text(form, "email") });
  if (!parsed.success) return { status: "error", fields: fieldErrors(parsed.error), email: text(form, "email") };
  const supabase = await getServerSupabase();
  if (!supabase) return NOT_CONFIGURED;

  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${await authOrigin()}/auth/confirm`,
  });
  if (error && error.status === 429) {
    return { status: "error", email: parsed.data.email, message: "Please wait a minute before asking again." };
  }
  if (error) console.error("[auth] reset request failed", error.code, error.status);
  return {
    status: "sent",
    email: parsed.data.email,
    message: "If an account exists for that email, we sent a link to reset the password.",
  };
}

export async function updatePassword(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const parsed = newPasswordSchema.safeParse({
    password: text(form, "password"),
    confirm: text(form, "confirm"),
  });
  if (!parsed.success) return { status: "error", fields: fieldErrors(parsed.error) };
  const supabase = await getServerSupabase();
  if (!supabase) return NOT_CONFIGURED;

  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) {
    return {
      status: "error",
      message: "This reset link has expired or was already used. Request a new one.",
    };
  }
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") {
      return { status: "error", fields: { password: "Choose a password you have not used here before." } };
    }
    if (error.code === "weak_password") {
      return { status: "error", fields: { password: "Choose a stronger password." } };
    }
    console.error("[auth] update password failed", error.code, error.status);
    return { status: "error", message: GENERIC_FAILURE };
  }
  redirect("/account?password=updated");
}

export async function signInWithGoogle(form: FormData): Promise<void> {
  const supabase = await getServerSupabase();
  if (!supabase) redirect("/login?error=unavailable");
  const next = safeNextPath(form.get("next"), "/account");
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${await authOrigin()}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error || !data.url) {
    console.error("[auth] google sign in failed", error?.code, error?.status);
    redirect("/login?error=google");
  }
  redirect(data.url);
}

export async function signOut(): Promise<void> {
  const supabase = await getServerSupabase();
  if (supabase) {
    const { error } = await supabase.auth.signOut();
    if (error) console.error("[auth] sign out failed", error.code, error.status);
  }
  redirect("/");
}
