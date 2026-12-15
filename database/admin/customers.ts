import "server-only";
import { getServerSupabase } from "@/lib/supabase/server";

/*
 * Customer accounts for staff. admin_customers checks the role in the database; addresses,
 * orders, returns and tickets are read as the signed-in staff member (RLS: staff read).
 * Guests have no account: find their orders by email on the orders page.
 */

export const CUSTOMER_PAGE_SIZE = 25;

async function client() {
  const db = await getServerSupabase();
  if (!db) throw new Error("Supabase is not configured");
  return db;
}

export async function listCustomers({ q, page }: { q: string; page: number }) {
  const db = await client();
  const { data, error } = await db.rpc("admin_customers", {
    p_search: q.trim() || undefined,
    p_limit: CUSTOMER_PAGE_SIZE,
    p_offset: (page - 1) * CUSTOMER_PAGE_SIZE,
  });
  if (error) throw new Error(`admin customers: ${error.code ?? ""} ${error.message}`.trim());
  return { customers: data, total: Number(data[0]?.total ?? 0) };
}

export type AdminCustomerRow = Awaited<ReturnType<typeof listCustomers>>["customers"][number];

export async function getCustomer(id: string) {
  const db = await client();
  const { data, error } = await db.rpc("admin_customers", { p_user_id: id, p_limit: 1 });
  if (error) throw new Error(`admin customer: ${error.code ?? ""} ${error.message}`.trim());
  const customer = data[0];
  if (!customer) return null;
  const [addresses, orders, tickets] = await Promise.all([
    db.from("addresses").select("id, name, line1, line2, landmark, city, state, pincode, phone, is_default").eq("user_id", id).order("is_default", { ascending: false }),
    db
      .from("orders")
      .select("id, order_number, status, payment_status, total_paise, created_at, returns (id, status)")
      .eq("user_id", id)
      .order("created_at", { ascending: false })
      .limit(50),
    db.from("support_tickets").select("id, ticket_number, subject, category, status, created_at").eq("user_id", id).order("created_at", { ascending: false }).limit(20),
  ]);
  for (const r of [addresses, orders, tickets]) if (r.error) throw new Error(`admin customer detail: ${r.error.code ?? ""} ${r.error.message}`.trim());
  return { ...customer, addresses: addresses.data ?? [], orders: orders.data ?? [], tickets: tickets.data ?? [] };
}
