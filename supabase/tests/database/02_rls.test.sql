-- P3.3 Row Level Security: anon, two customers, staff and admin.
begin;
create extension if not exists pgtap with schema extensions;
select plan(41);

-- Fixtures (as postgres, bypassing RLS) -----------------------------------
insert into auth.users (id, email, aud, role) values
  ('11111111-0000-0000-0000-000000000001', 'alice@example.com', 'authenticated', 'authenticated'),
  ('11111111-0000-0000-0000-000000000002', 'bob@example.com',   'authenticated', 'authenticated'),
  ('11111111-0000-0000-0000-000000000003', 'staff@example.com', 'authenticated', 'authenticated'),
  ('11111111-0000-0000-0000-000000000004', 'admin@example.com', 'authenticated', 'authenticated');
insert into public.user_roles (user_id, role) values
  ('11111111-0000-0000-0000-000000000003', 'staff'),
  ('11111111-0000-0000-0000-000000000004', 'admin');

insert into public.categories (id, name, slug) values ('22222222-0000-0000-0000-000000000001', 'Shirts', 'rls-shirts');
insert into public.categories (name, slug, is_visible) values ('Hidden', 'rls-hidden', false);
insert into public.products (id, name, slug, sku, price_paise, status, category_id) values
  ('33333333-0000-0000-0000-000000000001', 'Active', 'rls-active', 'RLS-A', 100000, 'active', '22222222-0000-0000-0000-000000000001'),
  ('33333333-0000-0000-0000-000000000002', 'Draft', 'rls-draft', 'RLS-D', 100000, 'draft', '22222222-0000-0000-0000-000000000001');
insert into public.product_variants (id, product_id, sku, size, colour) values
  ('44444444-0000-0000-0000-000000000001', '33333333-0000-0000-0000-000000000001', 'RLS-A-M', 'M', 'Black'),
  ('44444444-0000-0000-0000-000000000002', '33333333-0000-0000-0000-000000000002', 'RLS-D-M', 'M', 'Black');
update public.inventory set on_hand = 5, reserved = 2 where variant_id = '44444444-0000-0000-0000-000000000001';
insert into public.product_images (product_id, storage_path) values
  ('33333333-0000-0000-0000-000000000001', 'a.jpg'), ('33333333-0000-0000-0000-000000000002', 'd.jpg');

insert into public.addresses (user_id, name, phone, line1, city, state, pincode) values
  ('11111111-0000-0000-0000-000000000001', 'Alice', '9876543210', 'L1', 'Pune', 'Maharashtra', '411001'),
  ('11111111-0000-0000-0000-000000000002', 'Bob', '9876543210', 'L1', 'Pune', 'Maharashtra', '411001');
insert into public.orders (id, user_id, email, phone, shipping_address, subtotal_paise, total_paise, tax_inclusive, gst_rate_bp) values
  ('55555555-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', 'alice@example.com', '9876543210', '{}', 100000, 100000, true, 500),
  ('55555555-0000-0000-0000-000000000002', '11111111-0000-0000-0000-000000000002', 'bob@example.com', '9876543210', '{}', 100000, 100000, true, 500);
insert into public.order_items (order_id, product_name, sku, size, colour, unit_price_paise, quantity, line_total_paise) values
  ('55555555-0000-0000-0000-000000000001', 'Active', 'RLS-A-M', 'M', 'Black', 100000, 1, 100000),
  ('55555555-0000-0000-0000-000000000002', 'Active', 'RLS-A-M', 'M', 'Black', 100000, 1, 100000);
insert into public.payments (order_id, provider_order_id, amount_paise) values
  ('55555555-0000-0000-0000-000000000001', 'order_rls_a', 100000),
  ('55555555-0000-0000-0000-000000000002', 'order_rls_b', 100000);
insert into public.support_tickets (user_id, email, category, description) values
  ('11111111-0000-0000-0000-000000000001', 'alice@example.com', 'order', 'Alice ticket'),
  ('11111111-0000-0000-0000-000000000002', 'bob@example.com', 'order', 'Bob ticket');
insert into public.coupons (code, discount_type, value) values ('RLSTEST', 'fixed', 10000);
insert into public.site_content (key, data, is_published) values ('rls_published', '{}', true), ('rls_draft', '{}', false);
insert into public.newsletter_subscribers (email) values ('news@example.com');
insert into public.audit_logs (action, entity) values ('test', 'rls');

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  if uid is null then
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    set local role anon;
  else
    perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
    set local role authenticated;
  end if;
end $$;
grant execute on function pg_temp.act_as(uuid) to anon, authenticated;

-- Policy coverage: every table except rate_limits has at least one policy.
select is(
  (select array_agg(t.tablename::text order by t.tablename) from pg_tables t
   where t.schemaname = 'public'
     and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = t.tablename)),
  array['rate_limits'], 'every table except rate_limits has policies');

-- Anonymous visitor -------------------------------------------------------
select pg_temp.act_as(null);
select is((select count(*)::int from public.products where slug like 'rls-%'), 1, 'anon sees only active products');
select is((select count(*)::int from public.categories where slug like 'rls-%'), 1, 'anon sees only visible categories');
select is((select count(*)::int from public.product_variants where sku like 'RLS-%'), 1, 'anon sees variants of active products only');
select is((select count(*)::int from public.product_images where storage_path in ('a.jpg', 'd.jpg')), 1, 'anon sees images of active products only');
select is((select count(*)::int from public.inventory), 0, 'anon cannot read raw inventory');
select is((select available from public.get_variant_availability(array['33333333-0000-0000-0000-000000000001'::uuid, '33333333-0000-0000-0000-000000000002'::uuid])),
  3, 'anon gets availability (on hand − reserved) for active products only');
select is((select count(*)::int from public.orders), 0, 'anon sees no orders');
select is((select count(*)::int from public.coupons), 0, 'anon cannot list coupons');
select is((select count(*)::int from public.site_content where key like 'rls_%'), 1, 'anon sees only published site content');
select throws_ok($$ insert into public.products (name, slug, sku) values ('x', 'rls-x', 'RLS-X') $$,
  '42501', null, 'anon cannot create products');
select throws_ok($$ insert into public.newsletter_subscribers (email) values ('x@example.com') $$,
  '42501', null, 'anon cannot write newsletter directly');
select throws_ok($$ select public.is_admin() $$, '42501', null, 'anon cannot call role helpers');

-- Customer Alice ----------------------------------------------------------
select pg_temp.act_as('11111111-0000-0000-0000-000000000001');
select is((select count(*)::int from public.profiles), 1, 'customer sees only own profile');
select is((select count(*)::int from public.addresses), 1, 'customer sees only own addresses');
select is((select count(*)::int from public.orders), 1, 'customer sees only own orders');
select is((select count(*)::int from public.order_items), 1, 'customer sees only own order items');
select is((select count(*)::int from public.payments), 1, 'customer sees only own payments');
select is((select count(*)::int from public.support_tickets), 1, 'customer sees only own tickets');
select is((select count(*)::int from public.products where slug like 'rls-%'), 1, 'customer sees only active products');
select ok(public.is_admin() = false, 'customer is not admin');

select is_empty($$ update public.addresses set city = 'Mumbai' where user_id = '11111111-0000-0000-0000-000000000002' returning id $$,
  'customer cannot update another customer''s address');
select throws_ok(
  $$ insert into public.addresses (user_id, name, phone, line1, city, state, pincode)
     values ('11111111-0000-0000-0000-000000000002', 'X', '9876543210', 'L', 'Pune', 'MH', '411001') $$,
  '42501', null, 'customer cannot create an address for someone else');
select lives_ok(
  $$ insert into public.addresses (user_id, name, phone, line1, city, state, pincode)
     values ('11111111-0000-0000-0000-000000000001', 'Alice 2', '9876543210', 'L2', 'Pune', 'MH', '411002') $$,
  'customer can add own address');
select throws_ok(
  $$ insert into public.orders (user_id, email, phone, shipping_address, subtotal_paise, total_paise, tax_inclusive, gst_rate_bp)
     values ('11111111-0000-0000-0000-000000000001', 'alice@example.com', '9876543210', '{}', 1, 1, true, 0) $$,
  '42501', null, 'customer cannot create orders directly');
select is_empty($$ update public.orders set total_paise = 1, subtotal_paise = 1 where user_id = '11111111-0000-0000-0000-000000000001' returning id $$,
  'customer cannot change own order totals');
select throws_ok($$ insert into public.user_roles (user_id, role) values ('11111111-0000-0000-0000-000000000001', 'admin') $$,
  '42501', null, 'customer cannot grant themselves admin');
select is_empty($$ update public.products set price_paise = 1 where slug = 'rls-active' returning id $$,
  'customer cannot change prices');

-- Carts and wishlists: own only.
select lives_ok($$ insert into public.carts (id, user_id) values ('66666666-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001') $$,
  'customer can create own cart');
select lives_ok($$ insert into public.cart_items (cart_id, variant_id, quantity) values ('66666666-0000-0000-0000-000000000001', '44444444-0000-0000-0000-000000000001', 2) $$,
  'customer can add to own cart');
select throws_ok($$ insert into public.carts (user_id) values ('11111111-0000-0000-0000-000000000002') $$,
  '42501', null, 'customer cannot create a cart for someone else');

-- Customer Bob cannot see Alice's cart.
select pg_temp.act_as('11111111-0000-0000-0000-000000000002');
select is((select count(*)::int from public.cart_items), 0, 'other customer cannot see the cart items');
select throws_ok($$ insert into public.cart_items (cart_id, variant_id, quantity) values ('66666666-0000-0000-0000-000000000001', '44444444-0000-0000-0000-000000000001', 1) $$,
  '42501', null, 'other customer cannot add to someone else''s cart');

-- Staff -------------------------------------------------------------------
select pg_temp.act_as('11111111-0000-0000-0000-000000000003');
select is((select count(*)::int from public.products where slug like 'rls-%'), 2, 'staff sees draft products');
select is((select count(*)::int from public.orders where id::text like '55555555-%'), 2, 'staff sees every customer''s orders');
select isnt_empty($$ update public.inventory set on_hand = 10 where variant_id = '44444444-0000-0000-0000-000000000001' returning variant_id $$,
  'staff can update inventory');
select is((select count(*)::int from public.coupons where code = 'RLSTEST'), 1, 'staff can read coupons');
select throws_ok($$ insert into public.coupons (code, discount_type, value) values ('STAFFX', 'fixed', 100) $$,
  '42501', null, 'staff cannot create coupons');
select is((select count(*)::int from public.audit_logs), 0, 'staff cannot read audit logs');

-- Admin -------------------------------------------------------------------
select pg_temp.act_as('11111111-0000-0000-0000-000000000004');
select is((select count(*)::int from public.newsletter_subscribers where email = 'news@example.com'), 1, 'admin can read newsletter subscribers');
select lives_ok($$ insert into public.user_roles (user_id, role) values ('11111111-0000-0000-0000-000000000001', 'staff') $$,
  'admin can grant roles');

select * from finish();
rollback;
