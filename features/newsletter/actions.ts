"use server";

import { z } from "zod";
import { newsletterSignup } from "@/database/email";
import { sendQueuedEmailsSoon } from "@/features/email/outbox";
import { isSupabaseConfigured } from "@/lib/env.public";
import { allow, clientKey } from "@/lib/rate-limit";
import { getEmailProvider } from "@/services/email";

const schema = z.object({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
});

export type NewsletterState =
  | { status: "idle" }
  | { status: "invalid"; message: string }
  | { status: "not-saved"; message: string }
  | { status: "subscribed"; message: string }
  | { status: "saved"; message: string };

const NOT_SAVED: NewsletterState = {
  status: "not-saved",
  message: "Sorry, sign-up isn't available right now, so this email was not saved.",
};

/**
 * Double opt-in: stores the sign-up and queues an email with a link to confirm it. The reply is
 * the same whether or not the address was already subscribed, so the form cannot be used to
 * find out who is. Says plainly when nothing was saved or no email can be sent yet.
 */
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
    await newsletterSignup(parsed.data.email, "homepage");
  } catch (e) {
    console.error("[newsletter] subscribe failed", e instanceof Error ? e.message : e);
    return NOT_SAVED;
  }
  if (!getEmailProvider()) {
    return {
      status: "saved",
      message: "Thanks, your email is saved. Our confirmation emails aren't switched on yet, so you may need to sign up again later.",
    };
  }
  sendQueuedEmailsSoon();
  return { status: "subscribed", message: "Almost done: check your inbox for a link to confirm your sign-up." };
}
