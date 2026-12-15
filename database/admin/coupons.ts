import "server-only";
import { getServerSupabase } from "@/lib/supabase/server";
import type { CouponInput } from "@/features/admin/coupons/schemas";

/*
 * Coupons. Staff can read them; only admins can change them (RLS "coupons: admin manage").
 * A trigger logs every change.
 */

export class CouponWriteError extends Error {
  constructor(readonly code: "duplicate_code" | "used" | "not_found" | "forbidden") {
    super(code);
  }
}

async function client() {
  const db = await getServerSupabase();
  if (!db) throw new Error("Supabase is not configured");
  return db;
}

function fail(context: string, error: { message: string; code?: string; details?: string }): never {
  const text = `${error.message} ${error.details ?? ""}`;
  if (error.code === "23505" && text.includes("coupons_code")) throw new CouponWriteError("duplicate_code");
  if (error.code === "23503") throw new CouponWriteError("used");
  if (error.code === "42501") throw new CouponWriteError("forbidden");
  throw new Error(`admin coupons ${context}: ${error.code ?? ""} ${error.message}`.trim());
}

const COLUMNS = "id, code, description, discount_type, value, max_discount_paise, min_cart_paise, starts_at, expires_at, usage_limit_total, usage_limit_per_customer, is_active, updated_at";

export async function listAdminCoupons() {
  const db = await client();
  const [coupons, usage] = await Promise.all([
    db.from("coupons").select(COLUMNS).order("is_active", { ascending: false }).order("updated_at", { ascending: false }),
    db.rpc("admin_coupon_usage"),
  ]);
  if (coupons.error) fail("list", coupons.error);
  if (usage.error) fail("usage", usage.error);
  const byId = new Map(usage.data.map((u) => [u.coupon_id, u]));
  return coupons.data.map((c) => ({ ...c, uses: byId.get(c.id)?.uses ?? 0, discountGiven: byId.get(c.id)?.discount_paise ?? 0 }));
}

export type AdminCoupon = Awaited<ReturnType<typeof listAdminCoupons>>[number];

export async function getAdminCoupon(id: string): Promise<AdminCoupon | null> {
  const db = await client();
  const [coupon, usage] = await Promise.all([db.from("coupons").select(COLUMNS).eq("id", id).maybeSingle(), db.rpc("admin_coupon_usage")]);
  if (coupon.error) fail("get", coupon.error);
  if (usage.error) fail("usage", usage.error);
  if (!coupon.data) return null;
  const u = usage.data.find((x) => x.coupon_id === id);
  return { ...coupon.data, uses: u?.uses ?? 0, discountGiven: u?.discount_paise ?? 0 };
}

export async function createCoupon(input: CouponInput): Promise<string> {
  const db = await client();
  const { data, error } = await db.from("coupons").insert(input).select("id").single();
  if (error) fail("create", error);
  return data.id;
}

export async function updateCoupon(id: string, input: CouponInput): Promise<void> {
  const db = await client();
  const { data, error } = await db.from("coupons").update(input).eq("id", id).select("id");
  if (error) fail("update", error);
  if (!data.length) throw new CouponWriteError("not_found");
}

/** Deletes a coupon nobody has used; used coupons keep their history and are switched off instead. */
export async function deleteCoupon(id: string): Promise<void> {
  const db = await client();
  const { count, error: countError } = await db.from("coupon_redemptions").select("id", { count: "exact", head: true }).eq("coupon_id", id);
  if (countError) fail("delete check", countError);
  if (count) throw new CouponWriteError("used");
  const { data, error } = await db.from("coupons").delete().eq("id", id).select("id");
  if (error) fail("delete", error);
  if (!data.length) throw new CouponWriteError("not_found");
}
