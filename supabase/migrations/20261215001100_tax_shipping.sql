-- P4.4 Tax and shipping settings, plus per-line tax on order items.
--
-- One settings row. Defaults, to be confirmed by the owner and their accountant:
--   * listed prices include GST (Indian MRP must be inclusive of all taxes);
--   * apparel GST slabs: 5% when the per-piece taxable value is up to Rs 2,500, else 18%;
--   * shipping fee Rs 0 and no free-shipping threshold until the owner sets them.
create table public.store_settings (
  id boolean primary key default true check (id),
  prices_include_gst boolean not null default true,
  gst_low_rate_bp int not null default 500 check (gst_low_rate_bp between 0 and 10000),
  gst_high_rate_bp int not null default 1800 check (gst_high_rate_bp between 0 and 10000),
  -- Per-piece taxable value (after discounts, excluding GST) up to which the low rate applies.
  gst_threshold_paise bigint not null default 250000 check (gst_threshold_paise >= 0),
  shipping_fee_paise bigint not null default 0 check (shipping_fee_paise >= 0),
  -- Orders whose goods total (after discount) reaches this ship free; null = no free shipping.
  free_shipping_min_paise bigint check (free_shipping_min_paise is null or free_shipping_min_paise >= 0),
  updated_at timestamptz not null default now(),
  constraint store_settings_rates check (gst_low_rate_bp <= gst_high_rate_bp)
);
alter table public.store_settings enable row level security;
create trigger store_settings_updated_at before update on public.store_settings
  for each row execute function public.set_updated_at();
insert into public.store_settings default values;

create policy "store_settings: public read" on public.store_settings
  for select to anon, authenticated using (true);
create policy "store_settings: admin update" on public.store_settings
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- Per-line amounts so invoices and refunds can be worked out line by line.
alter table public.order_items
  add column discount_paise bigint not null default 0 check (discount_paise >= 0),
  add column tax_paise bigint not null default 0 check (tax_paise >= 0),
  add column gst_rate_bp int not null default 0 check (gst_rate_bp between 0 and 10000),
  add constraint order_items_discount_within_line check (discount_paise <= line_total_paise);

comment on column public.orders.gst_rate_bp is
  'Rate applied to shipping (the highest line rate, as shipping follows the principal supply). Line rates are on order_items.';
comment on column public.orders.tax_paise is
  'GST on goods and shipping. Included in total_paise already when tax_inclusive, added on top otherwise.';
