import { testAdmin } from "./helpers/supabase-admin";

/** Removes test products left behind by an interrupted run (local database only). */
export default async function globalSetup() {
  const admin = testAdmin();
  if (!admin) return;
  const { error } = await admin.from("products").delete().like("slug", "e2e-test-product-%");
  if (error) throw new Error(`e2e cleanup failed: ${error.message}`);
}
