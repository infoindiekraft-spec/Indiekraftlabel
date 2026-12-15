import "server-only";
import { z } from "zod";
import { getServerSupabase } from "@/lib/supabase/server";
import type { OrderStatus, PaymentStatus } from "@/lib/order-status";

/*
 * Dashboard figures from admin_dashboard (staff only; definitions in the migration and
 * DATABASE.md). Runs as the signed-in staff member; the result is validated before use.
 */

export const DASHBOARD_RANGES = [7, 30, 90] as const;
export type DashboardRange = (typeof DASHBOARD_RANGES)[number];

const count = z.number().int().nonnegative();
const paise = z.number().int().nonnegative();

const DashboardSchema = z.object({
  days: z.number().int(),
  from: z.string(),
  to: z.string(),
  revenue_paise: paise,
  previous_revenue_paise: paise,
  orders: count,
  previous_orders: count,
  mock_orders: count,
  to_fulfil: count,
  in_transit: count,
  awaiting_payment: count,
  delivered: count,
  customers: count,
  new_customers: count,
  daily: z.array(z.object({ day: z.string(), revenue_paise: paise, orders: count })),
  best_sellers: z.array(
    z.object({ product_id: z.string().nullable(), name: z.string(), slug: z.string().nullable(), units: count, revenue_paise: paise }),
  ),
  low_stock: z.array(
    z.object({
      variant_id: z.string(),
      product_id: z.string(),
      name: z.string(),
      sku: z.string(),
      size: z.string(),
      colour: z.string(),
      available: z.number().int(),
      threshold: count,
    }),
  ),
  low_stock_total: count,
  recent_orders: z.array(
    z.object({
      id: z.string(),
      order_number: z.string(),
      email: z.string(),
      total_paise: paise,
      status: z.custom<OrderStatus>((v) => typeof v === "string"),
      payment_status: z.custom<PaymentStatus>((v) => typeof v === "string"),
      created_at: z.string(),
    }),
  ),
});

export type Dashboard = z.infer<typeof DashboardSchema>;

export async function getDashboard(days: DashboardRange): Promise<Dashboard> {
  const db = await getServerSupabase();
  if (!db) throw new Error("Supabase is not configured");
  const { data, error } = await db.rpc("admin_dashboard", { p_days: days });
  if (error) throw new Error(`dashboard: ${error.code ?? ""} ${error.message}`.trim());
  return DashboardSchema.parse(data);
}
