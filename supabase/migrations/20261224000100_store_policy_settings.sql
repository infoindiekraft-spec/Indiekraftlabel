-- Owner's policy, 2026-12-24: shipping Rs 100, free from Rs 2,000, returns within 5 days.
-- Runs once, and only fills values still at their original defaults, so changes made in
-- Admin > Settings are kept.
update public.store_settings
  set shipping_fee_paise = 10000, free_shipping_min_paise = 200000
  where shipping_fee_paise = 0 and free_shipping_min_paise is null;
update public.store_settings set return_window_days = 5 where return_window_days is null;
