-- Owner, 2026-12-24. Runs once.

-- 1. Five kids' shirts already in the store also come in the sizes on the collar labels of the
--    new photos: 3 pieces of each. New designs and the men's shirts are added by the import.
with extra (product_sku, size, pos) as (values
  ('IK-KIDS-SH-01', '28', 2),
  ('IK-KIDS-SH-04', '20', 0), ('IK-KIDS-SH-04', '28', 2),
  ('IK-KIDS-SH-11', '20', 0),
  ('IK-KIDS-SH-14', '28', 2),
  ('IK-KIDS-SH-17', '20', 0)
), added as (
  insert into public.product_variants (product_id, sku, size, colour, colour_hex, sort_order)
    select p.id, p.sku || '-' || e.size, e.size, v.colour, v.colour_hex, e.pos
      from extra e
      join public.products p on p.sku = e.product_sku
      join public.product_variants v on v.product_id = p.id and v.size = '24'
    on conflict do nothing
    returning product_id
)
update public.products set description = replace(description, ' Size 24.', '')
  where id in (select product_id from added);

-- Stock rows are created by a trigger with the variant, so they are filled in a second step.
update public.inventory inv set on_hand = 3
  from public.product_variants v join public.products p on p.id = v.product_id
  where inv.variant_id = v.id and inv.on_hand = 0
    and v.sku in ('IK-KIDS-SH-01-28', 'IK-KIDS-SH-04-20', 'IK-KIDS-SH-04-28', 'IK-KIDS-SH-11-20', 'IK-KIDS-SH-14-28', 'IK-KIDS-SH-17-20');

-- 2. The business is not registered for GST, so no GST is worked out or shown. Only where the
--    original placeholder rates are still in place. Set the rates in Admin > Settings once registered.
update public.store_settings set gst_low_rate_bp = 0, gst_high_rate_bp = 0
  where gst_low_rate_bp = 500 and gst_high_rate_bp = 1800;
