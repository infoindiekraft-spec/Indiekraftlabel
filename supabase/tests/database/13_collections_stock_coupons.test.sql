-- P5.5 Collections, stock and coupons in the admin.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

insert into auth.users (id, email, aud, role) values
  ('f7000000-0000-0000-0000-000000000001', 'col-customer@example.com', 'authenticated', 'authenticated'),
  ('f7000000-0000-0000-0000-000000000002', 'col-staff@example.com', 'authenticated', 'authenticated'),
  ('f7000000-0000-0000-0000-000000000003', 'col-admin@example.com', 'authenticated', 'authenticated');
insert into public.user_roles (user_id, role) values
  ('f7000000-0000-0000-0000-000000000002', 'staff'), ('f7000000-0000-0000-0000-000000000003', 'admin');

-- Three products on sale: A and B in stock, C sold out.
insert into public.products (id, name, slug, sku, price_paise, status) values
  ('f8000000-0000-0000-0000-00000000000a', 'Col Tee A', 'col-tee-a', 'COL-A', 99900, 'draft'),
  ('f8000000-0000-0000-0000-00000000000b', 'Col Tee B', 'col-tee-b', 'COL-B', 99900, 'draft'),
  ('f8000000-0000-0000-0000-00000000000c', 'Col Tee C', 'col-tee-c', 'COL-C', 99900, 'draft');
insert into public.product_variants (id, product_id, sku, size, colour) values
  ('f9000000-0000-0000-0000-00000000000a', 'f8000000-0000-0000-0000-00000000000a', 'COL-A-M', 'M', 'Black'),
  ('f9000000-0000-0000-0000-00000000000b', 'f8000000-0000-0000-0000-00000000000b', 'COL-B-M', 'M', 'Black'),
  ('f9000000-0000-0000-0000-00000000000c', 'f8000000-0000-0000-0000-00000000000c', 'COL-C-M', 'M', 'Black');
update public.inventory set on_hand = 10, low_stock_threshold = 3 where variant_id = 'f9000000-0000-0000-0000-00000000000a';
update public.inventory set on_hand = 2, low_stock_threshold = 3 where variant_id = 'f9000000-0000-0000-0000-00000000000b';
update public.products set status = 'active' where sku like 'COL-%';

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;
grant execute on function pg_temp.act_as(uuid) to authenticated;
create function pg_temp.audits(p_entity_id text) returns text[] language sql security definer as $$
  select coalesce(array_agg(action order by id), '{}') from public.audit_logs where entity_id = p_entity_id
$$;
grant execute on function pg_temp.audits(text) to authenticated;
create function pg_temp.last_diff(p_entity_id text) returns jsonb language sql security definer as $$
  select diff from public.audit_logs where entity_id = p_entity_id order by id desc limit 1
$$;
grant execute on function pg_temp.last_diff(text) to authenticated;
create function pg_temp.members() returns text language sql security definer as $$
  select string_agg(p.sku, ',' order by cp.sort_order) from public.collection_products cp
    join public.products p on p.id = cp.product_id where cp.collection_id = 'fa000000-0000-0000-0000-000000000001'
$$;
grant execute on function pg_temp.members() to authenticated;

-- Collections, as staff.
select pg_temp.act_as('f7000000-0000-0000-0000-000000000002');
insert into public.collections (id, name, slug) values ('fa000000-0000-0000-0000-000000000001', 'Col Test', 'col-test');
select is(pg_temp.audits('fa000000-0000-0000-0000-000000000001'), array['collection.create'], 'creating a collection is logged');

select public.admin_arrange_collection('fa000000-0000-0000-0000-000000000001',
  array['f8000000-0000-0000-0000-00000000000c', 'f8000000-0000-0000-0000-00000000000b', 'f8000000-0000-0000-0000-00000000000a']::uuid[]);
select is(pg_temp.members(), 'COL-C,COL-B,COL-A', 'products are added in the given order');
select is(pg_temp.last_diff('fa000000-0000-0000-0000-000000000001') -> 'added', jsonb_build_array(
  'f8000000-0000-0000-0000-00000000000c', 'f8000000-0000-0000-0000-00000000000b', 'f8000000-0000-0000-0000-00000000000a'),
  'the products added are logged');

select public.admin_arrange_collection('fa000000-0000-0000-0000-000000000001',
  array['f8000000-0000-0000-0000-00000000000b', 'f8000000-0000-0000-0000-00000000000c']::uuid[]);
select is(pg_temp.members(), 'COL-B,COL-C', 'one call removes and reorders');
select is(pg_temp.last_diff('fa000000-0000-0000-0000-000000000001'),
  '{"added": [], "removed": ["f8000000-0000-0000-0000-00000000000a"]}'::jsonb, 'the removal is logged');
select is(cardinality(pg_temp.audits('fa000000-0000-0000-0000-000000000001')), 3, 'a pure reorder adds no log row');
select public.admin_arrange_collection('fa000000-0000-0000-0000-000000000001',
  array['f8000000-0000-0000-0000-00000000000c', 'f8000000-0000-0000-0000-00000000000b', 'f8000000-0000-0000-0000-00000000000a']::uuid[]);

select throws_ok($$ select public.admin_arrange_collection('fa000000-0000-0000-0000-000000000001',
  array['f8000000-0000-0000-0000-00000000000a', 'f8000000-0000-0000-0000-00000000000a']::uuid[]) $$,
  'P0001', 'unknown_product', 'a product listed twice is refused');
select throws_ok($$ select public.admin_arrange_collection('fa000000-0000-0000-0000-0000000000ff', '{}'::uuid[]) $$,
  'P0001', 'not_found', 'an unknown collection is refused');

update public.collections set is_visible = false where id = 'fa000000-0000-0000-0000-000000000001';
select is(pg_temp.last_diff('fa000000-0000-0000-0000-000000000001'), '{"is_visible": [true, false]}'::jsonb, 'hiding a collection is logged');
update public.collections set is_visible = true where id = 'fa000000-0000-0000-0000-000000000001';

-- Stock across sizes.
select is((select array_agg(sku order by sku) from public.admin_inventory('COL-', 'low')), array['COL-B-M'], 'running low: available at or below the alert level');
select is((select array_agg(sku order by sku) from public.admin_inventory('COL-', 'out')), array['COL-C-M'], 'sold out: nothing available');
select is((select count(*)::int from public.admin_inventory('Col Tee', 'all')), 3, 'search by product name finds every size');
reset role;
update public.products set status = 'archived' where sku = 'COL-C';
select pg_temp.act_as('f7000000-0000-0000-0000-000000000002');
select is((select count(*)::int from public.admin_inventory('COL-', 'all')), 2, 'archived products are not listed');
reset role;
update public.products set status = 'active' where sku = 'COL-C';

-- The store's recommended order inside the collection: in stock first, then the staff's order.
select is((select array_agg(p.sku order by s.ord) from public.search_products(p_collection => 'col-test') with ordinality as s(id, total, ord)
            join public.products p on p.id = s.id),
  array['COL-B', 'COL-A', 'COL-C'], 'the collection page follows the chosen order, sold-out last');

-- Coupons: staff read, only admins change.
select pg_temp.act_as('f7000000-0000-0000-0000-000000000002');
select throws_ok($$ insert into public.coupons (code, discount_type, value) values ('COLTEST10', 'percent', 1000) $$,
  '42501', null, 'staff cannot create coupons');
select is((select count(*)::int from public.admin_coupon_usage()), (select count(distinct r.coupon_id)::int from public.coupon_redemptions r
  join public.orders o on o.id = r.order_id where o.status not in ('payment_failed', 'cancelled')), 'staff can read coupon usage');
reset role;
select pg_temp.act_as('f7000000-0000-0000-0000-000000000003');
insert into public.coupons (id, code, discount_type, value) values ('fb000000-0000-0000-0000-000000000001', 'COLTEST10', 'percent', 1000);
update public.coupons set value = 1500 where id = 'fb000000-0000-0000-0000-000000000001';
select is(pg_temp.audits('fb000000-0000-0000-0000-000000000001'), array['coupon.create', 'coupon.update'], 'admins can create and change coupons, logged');
select is(pg_temp.last_diff('fb000000-0000-0000-0000-000000000001'), '{"value": [1000, 1500]}'::jsonb, 'the change is logged with old and new values');
reset role;

-- Customers can do none of this.
select pg_temp.act_as('f7000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.admin_arrange_collection('fa000000-0000-0000-0000-000000000001', '{}'::uuid[]) $$,
  'P0001', 'forbidden', 'a customer cannot change a collection');
select throws_ok($$ select * from public.admin_inventory() $$, 'P0001', 'forbidden', 'nor read stock levels');
reset role;

select * from finish();
rollback;
