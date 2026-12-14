"use server";

import { z } from "zod";

const schema = z.object({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
});

export type NewsletterState =
  | { status: "idle" }
  | { status: "invalid"; message: string }
  | { status: "not-saved"; message: string }
  | { status: "subscribed"; message: string };

/**
 * Validates the sign-up. Storage arrives with Supabase in Phase 3
 * (newsletter_subscribers); until then the response says plainly that
 * nothing was saved instead of pretending the sign-up worked.
 */
export async function subscribeToNewsletter(
  _prev: NewsletterState,
  formData: FormData,
): Promise<NewsletterState> {
  const parsed = schema.safeParse({ email: formData.get("email") });
  if (!parsed.success) {
    return { status: "invalid", message: "Enter a valid email address." };
  }
  return {
    status: "not-saved",
    message: "Thanks. Newsletter sign-up isn't connected yet, so this email was not saved.",
  };
}
