"use server";

import { confirmNewsletter, unsubscribeNewsletter } from "@/database/email";
import { hashLinkToken, isLinkToken } from "@/features/email/tokens";
import { isSupabaseConfigured } from "@/lib/env.public";

export type LinkState = { status: "idle" | "done" | "error"; message: string };

const BROKEN = "This link isn't valid. Use the newest email from us, or sign up again on the homepage.";

/** The confirm button on /newsletter/confirm. */
export async function confirmSubscription(_prev: LinkState, form: FormData): Promise<LinkState> {
  const token = form.get("token");
  if (!isLinkToken(token) || !isSupabaseConfigured()) return { status: "error", message: BROKEN };
  try {
    const result = await confirmNewsletter(hashLinkToken(token));
    if (result === "confirmed") return { status: "done", message: "You're subscribed. Thank you." };
    if (result === "expired") return { status: "error", message: "This link has expired. Sign up again on the homepage for a new one." };
    if (result === "unsubscribed") return { status: "error", message: "This address was unsubscribed. Sign up again on the homepage to come back." };
    return { status: "error", message: BROKEN };
  } catch (e) {
    console.error("[newsletter] confirm failed", e instanceof Error ? e.message : e);
    return { status: "error", message: "Sorry, that didn't work. Please try again in a moment." };
  }
}

/** The unsubscribe button on /newsletter/unsubscribe. */
export async function unsubscribe(_prev: LinkState, form: FormData): Promise<LinkState> {
  const token = form.get("token");
  if (!isLinkToken(token) || !isSupabaseConfigured()) return { status: "error", message: BROKEN };
  try {
    const result = await unsubscribeNewsletter(hashLinkToken(token));
    if (result === "unsubscribed") return { status: "done", message: "You're unsubscribed. You won't get our newsletter any more." };
    return { status: "error", message: BROKEN };
  } catch (e) {
    console.error("[newsletter] unsubscribe failed", e instanceof Error ? e.message : e);
    return { status: "error", message: "Sorry, that didn't work. Please try again in a moment." };
  }
}
