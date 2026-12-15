import type { Page } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { uniqueEmail } from "./mailpit";
import { createConfirmedUser, signInViaUi } from "./supabase-admin";

export const STAFF_PASSWORD = "e2e-Password-123";

/** Creates a confirmed account with the given role and signs it in, landing on `next`. */
export async function signInAsStaff(page: Page, admin: SupabaseClient<Database>, role: "staff" | "admin", next = "/admin") {
  const email = uniqueEmail(`e2e-${role}`);
  const id = await createConfirmedUser(admin, email, STAFF_PASSWORD);
  const { error } = await admin.from("user_roles").insert({ user_id: id, role });
  if (error) throw error;
  await signInViaUi(page, email, STAFF_PASSWORD, next);
  return { id, email };
}
