import { expect, type Page } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/**
 * Deletes test orders by email (exact, or a LIKE pattern with %). Payments block deleting
 * their order on purpose (records of money are never lost), so they go first, after the
 * refunds that point at them.
 */
export async function deleteTestOrders(admin: SupabaseClient<Database>, email: string) {
  const q = admin.from("orders").select("id");
  const { data, error } = await (email.includes("%") ? q.like("email", email) : q.eq("email", email));
  if (error) throw error;
  const ids = data.map((o) => o.id);
  if (!ids.length) return;
  const r = await admin.from("refunds").delete().in("order_id", ids);
  if (r.error) throw r.error;
  const p = await admin.from("payments").delete().in("order_id", ids);
  if (p.error) throw p.error;
  const o = await admin.from("orders").delete().in("id", ids);
  if (o.error) throw o.error;
}

/** Places and pays (test provider) a one-item guest order for size M of a test product. */
export async function placePaidOrder(page: Page, admin: SupabaseClient<Database>, slug: string, email: string) {
  await page.goto(`/products/${slug}`);
  await page.locator("fieldset", { hasText: "Size" }).locator("label", { hasText: /^M$/ }).click();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(page.getByRole("button", { name: /^Open cart, 1 item/ })).toBeVisible();
  await page.goto("/checkout");
  const main = page.getByRole("main");
  await main.getByRole("textbox", { name: "Email" }).fill(email);
  await main.getByRole("textbox", { name: "Full name" }).fill("Order Tester");
  await main.getByRole("textbox", { name: "Mobile number" }).fill("9876543210");
  await main.getByRole("textbox", { name: "House number, building, street" }).fill("3 Test Lane");
  await main.getByRole("textbox", { name: "PIN code" }).fill("560001");
  await main.getByRole("textbox", { name: "City" }).fill("Bengaluru");
  await main.getByLabel("State").selectOption("Karnataka");
  await main.getByRole("button", { name: /^Place order/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Pay (test)" }).click();
  await expect(page).toHaveURL(/\/order-success\?order=/);
  const { data, error } = await admin.from("orders").select("id, order_number, total_paise").eq("email", email).single();
  if (error) throw error;
  return data;
}
