import { DEFAULT_SETTINGS, setStoreSettings } from "./helpers/store-settings";
import { testAdmin } from "./helpers/supabase-admin";
import { deleteTestOrders } from "./helpers/test-orders";

/** Undoes what an interrupted run may have left: test products, coupons, store settings (local database only). */
export default async function globalSetup() {
  const admin = testAdmin();
  if (!admin) return;
  const { error } = await admin.from("products").delete().like("slug", "e2e-test-product-%");
  if (error) throw new Error(`e2e cleanup failed: ${error.message}`);
  await deleteTestOrders(admin, "e2e-coupon@example.com");
  await deleteTestOrders(admin, "e2e-checkout-%");
  const coupons = await admin.from("coupons").delete().like("code", "E2E-%");
  if (coupons.error) throw new Error(`e2e cleanup failed: ${coupons.error.message}`);
  await setStoreSettings(admin, DEFAULT_SETTINGS);
}
