-- P3.2 schema behaviour: triggers, constraints and order status machine.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

-- Every public table has RLS enabled.
select is(
  (select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity),
  0, 'RLS is enabled on every public table');

-- Profile created for each new auth user.
insert into auth.users (id, email, raw_user_meta_data, aud, role)
values ('00000000-0000-0000-0000-0000000000a1', 'schema-test@example.com', '{"full_name":"Schema Test"}', 'authenticated', 'authenticated');
select is((select full_name from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'),
  'Schema Test', 'new auth user gets a profile');

-- Products.
select throws_ok(
  $$ insert into public.products (name, slug, sku, status) values ('No price', 'no-price', 'T-NOPRICE', 'active') $$,
  '23514', null, 'active product needs a price');
select throws_ok(
  $$ insert into public.products (name, slug, sku, price_paise, mrp_paise) values ('Bad MRP', 'bad-mrp', 'T-BADMRP', 2000, 1000) $$,
  '23514', null, 'MRP cannot be below price');
select throws_ok(
  $$ insert into public.products (name, slug, sku) values ('Bad slug', 'Bad Slug', 'T-BADSLUG') $$,
  '23514', null, 'slug format enforced');

insert into public.products (id, name, slug, sku, price_paise, tags, material)
values ('00000000-0000-0000-0000-0000000000b1', 'Linen Shirt', 'test-linen-shirt', 'T-LINEN', 199900, '{summer}', 'Linen');
select is((select published_at from public.products where sku = 'T-LINEN'), null, 'draft has no published_at');
update public.products set status = 'active' where sku = 'T-LINEN';
select isnt((select published_at from public.products where sku = 'T-LINEN'), null, 'activating sets published_at');
select ok((select search_vector @@ to_tsquery('english', 'summer & linen') from public.products where sku = 'T-LINEN'),
  'search vector covers name, tags and material');

-- Variants get inventory rows; reserved cannot exceed on hand.
insert into public.product_variants (id, product_id, sku, size, colour, colour_hex)
values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000b1', 'T-LINEN-M', 'M', 'White', '#FFFFFF');
select is((select on_hand from public.inventory where variant_id = '00000000-0000-0000-0000-0000000000c1'), 0,
  'variant gets an inventory row with zero stock');
select throws_ok(
  $$ update public.inventory set on_hand = 1, reserved = 2 where variant_id = '00000000-0000-0000-0000-0000000000c1' $$,
  '23514', null, 'reserved cannot exceed on hand');

-- Addresses: Indian PIN code format and one default per user.
select throws_ok(
  $$ insert into public.addresses (user_id, name, phone, line1, city, state, pincode)
     values ('00000000-0000-0000-0000-0000000000a1', 'A', '9876543210', 'L1', 'Pune', 'Maharashtra', '01234') $$,
  '23514', null, 'PIN code must be 6 digits not starting with 0');
insert into public.addresses (user_id, name, phone, line1, city, state, pincode, is_default)
values ('00000000-0000-0000-0000-0000000000a1', 'A', '9876543210', 'L1', 'Pune', 'Maharashtra', '411001', true);
select throws_ok(
  $$ insert into public.addresses (user_id, name, phone, line1, city, state, pincode, is_default)
     values ('00000000-0000-0000-0000-0000000000a1', 'B', '9876543210', 'L2', 'Pune', 'Maharashtra', '411002', true) $$,
  '23505', null, 'only one default address per user');

-- Orders: totals must add up; numbers assigned; status machine enforced and logged.
select throws_ok(
  $$ insert into public.orders (email, phone, shipping_address, subtotal_paise, total_paise, tax_inclusive, gst_rate_bp)
     values ('a@example.com', '9876543210', '{}', 1000, 900, true, 500) $$,
  '23514', null, 'order total must match its parts');
insert into public.orders (id, email, phone, shipping_address, subtotal_paise, tax_paise, shipping_paise, total_paise, tax_inclusive, gst_rate_bp)
values ('00000000-0000-0000-0000-0000000000d1', 'a@example.com', '9876543210', '{}', 1000, 50, 100, 1150, false, 500);
select matches((select order_number from public.orders where id = '00000000-0000-0000-0000-0000000000d1'),
  '^IK-[0-9]{4}-[0-9]{6}$', 'order number assigned');
select throws_ok(
  $$ update public.orders set status = 'shipped' where id = '00000000-0000-0000-0000-0000000000d1' $$,
  '23514', null, 'pending_payment cannot jump to shipped');
update public.orders set status = 'confirmed' where id = '00000000-0000-0000-0000-0000000000d1';
select is((select count(*)::int from public.order_status_history where order_id = '00000000-0000-0000-0000-0000000000d1'), 2,
  'status changes are logged');
select throws_ok(
  $$ insert into public.order_items (order_id, product_name, sku, size, colour, unit_price_paise, quantity, line_total_paise)
     values ('00000000-0000-0000-0000-0000000000d1', 'X', 'X', 'M', 'Black', 500, 2, 999) $$,
  '23514', null, 'line total must equal unit price × quantity');

-- Coupons are case-insensitive.
insert into public.coupons (code, discount_type, value) values ('Welcome10', 'percent', 1000);
select is((select count(*)::int from public.coupons where code = 'WELCOME10'), 1, 'coupon codes are case-insensitive');

-- Rate limiter.
select is((select bool_and(public.rate_limit_hit('test-key', 60, 2)) from generate_series(1, 2)), true, 'rate limiter allows within limit');

select * from finish();
rollback;
