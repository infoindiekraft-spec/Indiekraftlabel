-- P4.5 Order creation: re-checks under lock, stock reservation, idempotency, release.
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

insert into auth.users (id, email, aud, role) values
  ('e0000000-0000-0000-0000-000000000001', 'erin@example.com', 'authenticated', 'authenticated');
insert into public.products (id, name, slug, sku, price_paise, status) values
  ('e3000000-0000-0000-0000-000000000001', 'Checkout Tee', 'co-tee', 'CO-T', 100000, 'active');
insert into public.product_variants (id, product_id, sku, size, colour) values
  ('e4000000-0000-0000-0000-000000000001', 'e3000000-0000-0000-0000-000000000001', 'CO-T-M', 'M', 'Black'),
  ('e4000000-0000-0000-0000-000000000002', 'e3000000-0000-0000-0000-000000000001', 'CO-T-L', 'L', 'Black');
update public.inventory set on_hand = 3 where variant_id in ('e4000000-0000-0000-0000-000000000001', 'e4000000-0000-0000-0000-000000000002');
insert into public.coupons (code, discount_type, value, usage_limit_total) values ('CO-ONE', 'fixed', 10000, 1);

-- Places an order: items as (variant, qty) pairs at ₹1,000 each, tax-inclusive, no shipping.
create function pg_temp.place(token uuid, items jsonb, coupon text default null, discount bigint default 0,
                              email text default 'erin@example.com')
returns table (order_id uuid, order_number text, created boolean) language sql as $$
  select * from public.create_order(
    token, null, email, '9876543210', '{"name":"Erin","pincode":"411001"}'::jsonb, items,
    (select coalesce(sum((e ->> 'quantity')::int * (e ->> 'unit_price_paise')::bigint), 0) from jsonb_array_elements(items) e)::bigint,
    discount, 0, 0,
    (select coalesce(sum((e ->> 'quantity')::int * (e ->> 'unit_price_paise')::bigint), 0) from jsonb_array_elements(items) e)::bigint - discount,
    true, 500, coupon)
$$;
create function pg_temp.item(variant text, qty int, price bigint default 100000, discount bigint default 0)
returns jsonb language sql as $$
  select jsonb_build_object('variant_id', variant, 'quantity', qty, 'unit_price_paise', price, 'discount_paise', discount, 'tax_paise', 0, 'gst_rate_bp', 500)
$$;
create function pg_temp.reserved(variant text) returns int language sql as $$
  select reserved from public.inventory where variant_id = variant::uuid
$$;

-- A first order reserves stock and snapshots the items.
select is((select created from pg_temp.place('f0000000-0000-0000-0000-000000000001',
  jsonb_build_array(pg_temp.item('e4000000-0000-0000-0000-000000000001', 2)))), true, 'order created');
select is(pg_temp.reserved('e4000000-0000-0000-0000-000000000001'), 2, 'stock reserved');
select is((select status::text from public.orders where checkout_token = 'f0000000-0000-0000-0000-000000000001'), 'pending_payment', 'awaiting payment');
select is((select stock_state from public.orders where checkout_token = 'f0000000-0000-0000-0000-000000000001'), 'reserved', 'stock state reserved');
select ok((select reservation_expires_at > now() + interval '29 minutes' from public.orders where checkout_token = 'f0000000-0000-0000-0000-000000000001'),
  'reservation lasts 30 minutes');
select is((select product_name || ' ' || size || ' x' || quantity from public.order_items oi join public.orders o on o.id = oi.order_id
  where o.checkout_token = 'f0000000-0000-0000-0000-000000000001'), 'Checkout Tee M x2', 'items snapshotted');
select matches((select order_number from public.orders where checkout_token = 'f0000000-0000-0000-0000-000000000001'), '^IK-\d{4}-\d{6}$', 'order number assigned');

-- Same checkout token: the same order, nothing reserved twice.
select is((select created from pg_temp.place('f0000000-0000-0000-0000-000000000001',
  jsonb_build_array(pg_temp.item('e4000000-0000-0000-0000-000000000001', 2)))), false, 'a repeated submission returns the first order');
select is(pg_temp.reserved('e4000000-0000-0000-0000-000000000001'), 2, 'nothing reserved twice');

-- Checks made under lock.
select throws_ok($$ select * from pg_temp.place('f0000000-0000-0000-0000-000000000002',
  jsonb_build_array(pg_temp.item('e4000000-0000-0000-0000-000000000001', 2))) $$, 'P0001', 'insufficient_stock', 'cannot reserve more than is free');
select throws_ok($$ select * from pg_temp.place('f0000000-0000-0000-0000-000000000002',
  jsonb_build_array(pg_temp.item('e4000000-0000-0000-0000-000000000002', 1, 90000))) $$, 'P0001', 'price_changed', 'a stale price is refused');
select throws_ok($$ select * from pg_temp.place('f0000000-0000-0000-0000-000000000002', '[]'::jsonb) $$, 'P0001', 'empty_cart', 'empty cart refused');
select throws_ok($$ select * from public.create_order('f0000000-0000-0000-0000-000000000002', null, 'erin@example.com', '9876543210', '{}'::jsonb,
  jsonb_build_array(pg_temp.item('e4000000-0000-0000-0000-000000000002', 1)), 99999, 0, 0, 0, 99999, true, 500) $$,
  'P0001', 'totals_changed', 'a subtotal that does not match the prices is refused');
select is(pg_temp.reserved('e4000000-0000-0000-0000-000000000002'), 0, 'failed attempts reserve nothing');

update public.products set status = 'draft' where id = 'e3000000-0000-0000-0000-000000000001';
select throws_ok($$ select * from pg_temp.place('f0000000-0000-0000-0000-000000000002',
  jsonb_build_array(pg_temp.item('e4000000-0000-0000-0000-000000000002', 1))) $$, 'P0001', 'unavailable', 'unpublished products cannot be ordered');
update public.products set status = 'active' where id = 'e3000000-0000-0000-0000-000000000001';

-- Coupons: re-evaluated under lock; the last use cannot be taken twice.
select throws_ok($$ select * from pg_temp.place('f0000000-0000-0000-0000-000000000003',
  jsonb_build_array(pg_temp.item('e4000000-0000-0000-0000-000000000002', 1, 100000, 5000)), 'CO-ONE', 5000) $$,
  'P0001', 'totals_changed', 'a discount that does not match the coupon is refused');
select is((select created from pg_temp.place('f0000000-0000-0000-0000-000000000003',
  jsonb_build_array(pg_temp.item('e4000000-0000-0000-0000-000000000002', 1, 100000, 10000)), 'co-one', 10000)), true, 'order with coupon');
select is((select coupon_code from public.orders where checkout_token = 'f0000000-0000-0000-0000-000000000003'), 'CO-ONE', 'coupon recorded');
select is((select count(*)::int from public.coupon_redemptions r join public.orders o on o.id = r.order_id
  where o.checkout_token = 'f0000000-0000-0000-0000-000000000003'), 1, 'redemption recorded');
select throws_ok($$ select * from pg_temp.place('f0000000-0000-0000-0000-000000000004',
  jsonb_build_array(pg_temp.item('e4000000-0000-0000-0000-000000000002', 1, 100000, 10000)), 'CO-ONE', 10000, 'other@example.com') $$,
  'P0001', 'coupon_exhausted', 'the last use cannot be taken twice');

-- Release: cancelling gives back stock and the coupon use.
select ok(public.release_order_reservation((select id from public.orders where checkout_token = 'f0000000-0000-0000-0000-000000000003'), 'test'),
  'reservation released');
select is(pg_temp.reserved('e4000000-0000-0000-0000-000000000002'), 0, 'stock given back');
select is((select error from public.evaluate_coupon('CO-ONE', 100000)), null, 'coupon use given back');

-- Expired reservations are released (also run at the start of every order).
update public.orders set reservation_expires_at = now() - interval '1 minute'
 where checkout_token = 'f0000000-0000-0000-0000-000000000001';
select is(public.release_expired_reservations(), 1, 'expired order released');
select is(pg_temp.reserved('e4000000-0000-0000-0000-000000000001'), 0, 'its stock is free again');

select * from finish();
rollback;
