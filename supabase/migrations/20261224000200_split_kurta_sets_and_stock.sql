-- Owner, 2026-12-24: show kurta pyjama sets and 3-piece kurta sets separately, and stock 3 of
-- each imported design. Runs once. Does nothing on databases without the imported products.

-- 1. A category of its own for the 3-piece sets; the existing one keeps the kurta pyjama sets.
insert into public.categories (name, slug, sort_order)
  select 'Kids'' 3-piece kurta sets', 'kids-3-piece-kurta-sets', 12
  where exists (select 1 from public.categories where slug = 'kids-kurta-sets')
  on conflict (slug) do nothing;
update public.categories set name = 'Kids'' kurta pyjama sets'
  where slug = 'kids-kurta-sets' and name = 'Kids'' kurta sets';
update public.categories set sort_order = 13 where slug = 'kids-co-ord-sets' and sort_order = 12;

update public.products p set category_id = new_cat.id
  from public.categories old_cat, public.categories new_cat
  where p.sku like 'IK-KIDS-K3-%' and p.category_id = old_cat.id
    and old_cat.slug = 'kids-kurta-sets' and new_cat.slug = 'kids-3-piece-kurta-sets';

-- The old cover showed a 3-piece set. The import that follows on deploy picks a new one.
update public.categories c set image_path = null
  from public.product_images i join public.products p on p.id = i.product_id
  where c.slug = 'kids-kurta-sets' and c.image_path = i.storage_path and p.sku like 'IK-KIDS-K3-%';

-- 2. Three of each design, only where stock was never set and nothing was ever ordered.
update public.inventory inv set on_hand = 3
  from public.product_variants v join public.products p on p.id = v.product_id
  where inv.variant_id = v.id and p.sku like 'IK-KIDS-%' and inv.on_hand = 0
    and not exists (select 1 from public.order_items oi where oi.variant_id = v.id)
    and not exists (select 1 from public.audit_logs a where a.action = 'inventory.adjust' and a.entity_id = v.id::text);
