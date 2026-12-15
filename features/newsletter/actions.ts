"use server";

import { z } from "zod";
import { addSubscriber } from "@/database/newsletter";
import { isSupabaseConfigured } from "@/lib/env.public";
import { allow, clientKey } from "@/lib/rate-limit";

const schema = z.object({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
});

export type NewsletterState =
  | { status: "idle" }
  | { status: "invalid"; message: string }
  | { status: "not-saved"; message: string }
  | { status: "subscribed"; message: string };

const NOT_SAVED: NewsletterState = {
  status: "not-saved",
  message: "Sorry, sign-up isn't available right now, so this email was not saved.",
};

/** Stores the sign-up in newsletter_subscribers. Says plainly when nothing was saved. */
export async function subscribeToNewsletter(
  _prev: NewsletterState,
  formData: FormData,
): Promise<NewsletterState> {
  const parsed = schema.safeParse({ email: formData.get("email") });
  if (!parsed.success) {
    return { status: "invalid", message: "Enter a valid email address." };
  }
  if (!isSupabaseConfigured()) return NOT_SAVED;
  try {
    if (!(await allow("newsletter", await clientKey(), 5, 600))) {
      return { status: "invalid", message: "Too many attempts. Please try again in a few minutes." };
    }
    await addSubscriber(parsed.data.email, "homepage");
  } catch (e) {
    console.error("[newsletter] subscribe failed", e);
    return NOT_SAVED;
  }
  return { status: "subscribed", message: "Thanks, you're signed up." };
}
