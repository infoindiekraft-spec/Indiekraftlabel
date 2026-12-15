import "server-only";
import { getAdminSupabase } from "@/lib/supabase/admin";

/**
 * Adds (or re-activates) a newsletter subscriber. Uses the service role because
 * visitors have no direct write access to newsletter_subscribers (RLS: admin only).
 */
export async function addSubscriber(email: string, source: string): Promise<void> {
  const { error } = await getAdminSupabase()
    .from("newsletter_subscribers")
    .upsert({ email, source, unsubscribed_at: null }, { onConflict: "email" });
  if (error) throw new Error(`addSubscriber: ${error.code} ${error.message}`);
}
