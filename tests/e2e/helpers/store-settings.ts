import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

type Settings = Database["public"]["Tables"]["store_settings"]["Update"];

/** Fixed settings for the tests, with GST on so its maths is covered (the live store has it off). */
export const DEFAULT_SETTINGS: Settings = {
  prices_include_gst: true,
  gst_low_rate_bp: 500,
  gst_high_rate_bp: 1800,
  gst_threshold_paise: 250000,
  shipping_fee_paise: 0,
  free_shipping_min_paise: null,
  // No return policy yet: customers can't ask for returns online.
  return_window_days: null,
};

export async function setStoreSettings(admin: SupabaseClient<Database>, settings: Settings) {
  const { error } = await admin.from("store_settings").update(settings).eq("id", true);
  if (error) throw error;
}
