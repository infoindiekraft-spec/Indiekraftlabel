import "server-only";
import { isSupabaseConfigured } from "@/lib/env.public";
import { getAdminSupabase } from "@/lib/supabase/admin";
import type { TaxSettings } from "@/features/cart/totals";

/**
 * Defaults used in sample mode, matching the database defaults (store_settings). They are
 * placeholders for the owner and their accountant to confirm: prices include GST, apparel
 * slabs 5% / 18% split at ₹2,500 per piece, shipping ₹0, no free-shipping threshold.
 */
export const DEFAULT_TAX_SETTINGS: TaxSettings = {
  pricesIncludeGst: true,
  gstLowRateBp: 500,
  gstHighRateBp: 1800,
  gstThreshold: 250000,
  shippingFee: 0,
  freeShippingMin: null,
};

/** Tax and shipping settings, read fresh (carts and orders are always priced from current data). */
export async function getTaxSettings(): Promise<TaxSettings> {
  if (!isSupabaseConfigured()) return DEFAULT_TAX_SETTINGS;
  const { data, error } = await getAdminSupabase().from("store_settings").select("*").single();
  if (error) throw new Error(`store settings: ${error.code ?? ""} ${error.message}`.trim());
  return {
    pricesIncludeGst: data.prices_include_gst,
    gstLowRateBp: data.gst_low_rate_bp,
    gstHighRateBp: data.gst_high_rate_bp,
    gstThreshold: data.gst_threshold_paise,
    shippingFee: data.shipping_fee_paise,
    freeShippingMin: data.free_shipping_min_paise,
  };
}

/**
 * Days after delivery in which customers can ask for a return online, or null while the owner
 * has not set a return policy (online requests stay closed; customers contact the store).
 */
export async function getReturnWindowDays(): Promise<number | null> {
  if (!isSupabaseConfigured()) return null;
  const { data, error } = await getAdminSupabase().from("store_settings").select("return_window_days").single();
  if (error) throw new Error(`store settings: ${error.code ?? ""} ${error.message}`.trim());
  return data.return_window_days;
}
