-- P5.3 Products in the admin: publishing rules, last-size guard and the audit trail.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email, aud, role) values
  ('f1000000-0000-0000-0000-000000000001', 'prod-customer@example.com', 'authenticated', 'authenticated'),
  ('f1000000-0000-0000-0000-000000000002', 'prod-staff@example.com', 'authenticated', 'authenticated');
insert into public.user_roles (user_id, role) values ('f1000000-0000-0000-0000-000000000002', 'staff');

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
-- Audit rows are admin-only under RLS; the test reads them through these helpers.
create function pg_temp.audit_diff(p_entity_id text, p_action text) returns jsonb language sql security definer as $$
  select diff from public.audit_logs where entity_id = p_entity_id and action = p_action order by id desc limit 1
$$;
grant execute on function pg_temp.audit_diff(text, text) to authenticated;

-- Staff create a draft without a price.
select pg_temp.act_as('f1000000-0000-0000-0000-000000000002');
insert into public.products (id, name, slug, sku) values ('f2000000-0000-0000-0000-000000000001', 'Audit Shirt', 'audit-shirt', 'AUD-SH');
select is(pg_temp.audits('f2000000-0000-0000-0000-000000000001'), array['product.create'], 'creating a product is logged');
select throws_ok($$ select public.admin_set_product_status('f2000000-0000-0000-0000-000000000001', 'active') $$, 'P0001', 'no_price', 'no publishing without a price');

update public.products set price_paise = 199900, mrp_paise = 249900 where id = 'f2000000-0000-0000-0000-000000000001';
select is(pg_temp.audit_diff('f2000000-0000-0000-0000-000000000001', 'product.update'),
  '{"mrp_paise": [null, 249900], "price_paise": [null, 199900]}'::jsonb, 'a price change logs old and new values only');
select throws_ok($$ select public.admin_set_product_status('f2000000-0000-0000-0000-000000000001', 'active') $$, 'P0001', 'no_variants', 'no publishing without a size on sale');

insert into public.product_variants (id, product_id, sku, size, colour) values
  ('f3000000-0000-0000-0000-000000000001', 'f2000000-0000-0000-0000-000000000001', 'AUD-SH-BLA-M', 'M', 'Black');
select is(public.admin_set_product_status('f2000000-0000-0000-0000-000000000001', 'active'), 'active'::public.product_status, 'publishes with a price and a size');
select ok((select published_at is not null from public.products where id = 'f2000000-0000-0000-0000-000000000001'), 'publish date recorded');
select is(pg_temp.audits('f3000000-0000-0000-0000-000000000001'), array['variant.create'], 'adding a size is logged');

update public.inventory set on_hand = 12 where variant_id = 'f3000000-0000-0000-0000-000000000001';
select is(pg_temp.audit_diff('f3000000-0000-0000-0000-000000000001', 'inventory.adjust'),
  '{"on_hand": [0, 12]}'::jsonb, 'stock changes by staff are logged');
update public.products set updated_at = now() where id = 'f2000000-0000-0000-0000-000000000001';
select is(cardinality(pg_temp.audits('f2000000-0000-0000-0000-000000000001')), 3,
  'an update that changes nothing audited is not logged');

-- The last size on sale cannot be switched off while the product is on sale.
set constraints product_variants_keep_sellable immediate;
select throws_ok($$ update public.product_variants set is_active = false where id = 'f3000000-0000-0000-0000-000000000001' $$,
  'P0001', 'last_active_variant', 'the last size on sale stays while the product is on sale');
select throws_ok($$ delete from public.product_variants where id = 'f3000000-0000-0000-0000-000000000001' $$,
  'P0001', 'last_active_variant', 'nor can it be deleted');
select lives_ok($$ select public.admin_set_product_status('f2000000-0000-0000-0000-000000000001', 'draft');
                   update public.product_variants set is_active = false where id = 'f3000000-0000-0000-0000-000000000001' $$,
  'a draft can have every size switched off');
reset role;

-- Changes without a staff session (checkout, payments) are not logged here.
select set_config('request.jwt.claims', '', true);
update public.inventory set reserved = 1 where variant_id = 'f3000000-0000-0000-0000-000000000001';
update public.inventory set on_hand = 11, reserved = 0 where variant_id = 'f3000000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.audit_logs where entity_id = 'f3000000-0000-0000-0000-000000000001' and action = 'inventory.adjust'), 1,
  'system stock movements are not logged as staff changes');

-- Customers can do none of this.
select pg_temp.act_as('f1000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.admin_set_product_status('f2000000-0000-0000-0000-000000000001', 'active') $$, 'P0001', 'forbidden', 'customers cannot publish');
select is_empty($$ update public.products set price_paise = 1 where id = 'f2000000-0000-0000-0000-000000000001' returning id $$, 'customers cannot change prices');
select throws_ok($$ insert into public.products (name, slug, sku) values ('X', 'x-cust', 'X-CUST') $$, '42501', null, 'customers cannot create products');
reset role;

select * from finish();
rollback;
