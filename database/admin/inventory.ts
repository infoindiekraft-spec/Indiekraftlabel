import "server-only";
import { getServerSupabase } from "@/lib/supabase/server";
import { AdminWriteError } from "./products";

/* Stock across every size. Runs as the signed-in staff member; stock changes are audited by trigger. */

export const INVENTORY_PAGE_SIZE = 50;
export const INVENTORY_FILTERS = ["all", "low", "out"] as const;
export type InventoryFilter = (typeof INVENTORY_FILTERS)[number];

async function client() {
  const db = await getServerSupabase();
  if (!db) throw new Error("Supabase is not configured");
  return db;
}

export async function listInventory({ q, filter, page }: { q: string; filter: InventoryFilter; page: number }) {
  const db = await client();
  const { data, error } = await db.rpc("admin_inventory", {
    p_search: q || undefined,
    p_filter: filter,
    p_limit: INVENTORY_PAGE_SIZE,
    p_offset: (page - 1) * INVENTORY_PAGE_SIZE,
  });
  if (error) throw new Error(`admin inventory list: ${error.code ?? ""} ${error.message}`);
  return { rows: data, total: data[0]?.total ?? 0 };
}

export type InventoryRow = Awaited<ReturnType<typeof listInventory>>["rows"][number];

export async function setStockLevels(variantId: string, onHand: number, threshold: number): Promise<void> {
  const db = await client();
  const { data, error } = await db.from("inventory").update({ on_hand: onHand, low_stock_threshold: threshold }).eq("variant_id", variantId).select("variant_id");
  if (error) {
    if (error.code === "23514" && error.message.includes("inventory_reserved_within_on_hand")) throw new AdminWriteError("below_reserved");
    throw new Error(`admin inventory save: ${error.code ?? ""} ${error.message}`);
  }
  if (!data.length) throw new AdminWriteError("not_found");
}
