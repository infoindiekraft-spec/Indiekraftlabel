import { DEFAULT_SETTINGS, setStoreSettings } from "./helpers/store-settings";
import { testAdmin } from "./helpers/supabase-admin";
import { deleteTestOrders } from "./helpers/test-orders";

/** Undoes what an interrupted run may have left: test products and their photos, test collections, coupons, store settings (local database only). */
export default async function globalSetup() {
  const admin = testAdmin();
  if (!admin) return;
  const { data: leftovers } = await admin.from("products").select("id").like("slug", "e2e-test-product-%");
  for (const { id } of leftovers ?? []) {
    const { data: files } = await admin.storage.from("product-media").list(`products/${id}`);
    if (files?.length) await admin.storage.from("product-media").remove(files.map((f) => `products/${id}/${f.name}`));
  }
  const { data: collections } = await admin.from("collections").delete().like("slug", "e2e-test-collection-%").select("banner_path");
  const banners = (collections ?? []).flatMap((c) => (c.banner_path?.startsWith("campaigns/") ? [c.banner_path] : []));
  if (banners.length) await admin.storage.from("product-media").remove(banners);
  const { error } = await admin.from("products").delete().like("slug", "e2e-test-product-%");
  if (error) throw new Error(`e2e cleanup failed: ${error.message}`);
  await deleteTestOrders(admin, "e2e-coupon@example.com");
  await deleteTestOrders(admin, "e2e-checkout-%");
  const coupons = await admin.from("coupons").delete().like("code", "E2E-%");
  if (coupons.error) throw new Error(`e2e cleanup failed: ${coupons.error.message}`);
  await setStoreSettings(admin, DEFAULT_SETTINGS);
  // Assistant limits are per network address, and every local test shares one.
  await admin.from("rate_limits").delete().like("key", "ai:%");
}
