import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/**
 * Deletes test orders by email (exact, or a LIKE pattern with %). Payments block deleting
 * their order on purpose (records of money are never lost), so they go first.
 */
export async function deleteTestOrders(admin: SupabaseClient<Database>, email: string) {
  const q = admin.from("orders").select("id");
  const { data, error } = await (email.includes("%") ? q.like("email", email) : q.eq("email", email));
  if (error) throw error;
  const ids = data.map((o) => o.id);
  if (!ids.length) return;
  const p = await admin.from("payments").delete().in("order_id", ids);
  if (p.error) throw p.error;
  const o = await admin.from("orders").delete().in("id", ids);
  if (o.error) throw o.error;
}
