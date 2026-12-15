-- P4.3 Coupon evaluation: windows, limits, minimum cart and discount maths.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

insert into auth.users (id, email, aud, role) values
  ('c0000000-0000-0000-0000-000000000001', 'cara@example.com', 'authenticated', 'authenticated'),
  ('c0000000-0000-0000-0000-000000000002', 'dev@example.com', 'authenticated', 'authenticated');

insert into public.coupons (code, discount_type, value, max_discount_paise, min_cart_paise, starts_at, expires_at, usage_limit_total, usage_limit_per_customer, is_active) values
  ('CT-PCT10',  'percent', 1000, null,  0,      null,                       null,                       null, null, true),
  ('CT-PCTCAP', 'percent', 5000, 20000, 0,      null,                       null,                       null, null, true),
  ('CT-FIXED',  'fixed',   50000, null, 100000, null,                       null,                       null, null, true),
  ('CT-OFF',    'fixed',   100,  null,  0,      null,                       null,                       null, null, false),
  ('CT-SOON',   'fixed',   100,  null,  0,      now() + interval '1 day',   null,                       null, null, true),
  ('CT-OLD',    'fixed',   100,  null,  0,      null,                       now() - interval '1 second', null, null, true),
  ('CT-ONCE',   'fixed',   100,  null,  0,      null,                       null,                       2,    1,    true);

create function pg_temp.ev(code text, subtotal bigint, uid uuid default null, email text default null)
returns table (discount_paise bigint, error text) language sql as $$
  select e.discount_paise, e.error from public.evaluate_coupon(code, subtotal, uid, email) e
$$;

select is((select discount_paise from pg_temp.ev('CT-PCT10', 199999)), 19999::bigint, 'percent discount rounds down to the paisa');
select is((select discount_paise from pg_temp.ev('ct-pct10', 100000)), 10000::bigint, 'codes are case-insensitive');
select is((select discount_paise from pg_temp.ev('CT-PCTCAP', 100000)), 20000::bigint, 'percent discount respects its cap');
select is((select discount_paise from pg_temp.ev('CT-FIXED', 120000)), 50000::bigint, 'fixed discount');
select is((select error from pg_temp.ev('CT-FIXED', 99999)), 'min_cart', 'minimum cart value enforced');
select is((select min_cart_paise from public.evaluate_coupon('CT-FIXED', 1)), 100000::bigint, 'minimum is reported for the message');
select is((select error from pg_temp.ev('NOPE-123', 100000)), 'invalid', 'unknown code');
select is((select error from pg_temp.ev('CT-OFF', 100000)), 'invalid', 'inactive code looks the same as unknown');
select is((select error from pg_temp.ev('CT-SOON', 100000)), 'invalid', 'not-yet-started code looks the same as unknown');
select is((select error from pg_temp.ev('CT-OLD', 100000)), 'expired', 'expired code');
select is((select coupon_id from public.evaluate_coupon('CT-OFF', 100000)), null, 'inactive code reveals no id');

-- Usage limits: total 2, one per customer.
insert into public.orders (id, user_id, email, phone, shipping_address, subtotal_paise, total_paise, tax_inclusive, gst_rate_bp) values
  ('c5555555-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'cara@example.com', '9876543210', '{}', 1000, 1000, true, 0);
insert into public.coupon_redemptions (coupon_id, order_id, user_id, email, discount_paise)
  select id, 'c5555555-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', 'cara@example.com', 100
  from public.coupons where code = 'CT-ONCE';

select is((select error from pg_temp.ev('CT-ONCE', 1000, 'c0000000-0000-0000-0000-000000000001')), 'used', 'per-customer limit by account');
select is((select error from pg_temp.ev('CT-ONCE', 1000, null, 'CARA@example.com')), 'used', 'per-customer limit by email (any case)');
select is((select error from pg_temp.ev('CT-ONCE', 1000, 'c0000000-0000-0000-0000-000000000002', 'dev@example.com')), null, 'another customer can still use it');
select is((select error from pg_temp.ev('CT-ONCE', 1000)), null, 'anonymous check skips the per-customer limit');

insert into public.orders (id, user_id, email, phone, shipping_address, subtotal_paise, total_paise, tax_inclusive, gst_rate_bp) values
  ('c5555555-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002', 'dev@example.com', '9876543210', '{}', 1000, 1000, true, 0);
insert into public.coupon_redemptions (coupon_id, order_id, user_id, email, discount_paise)
  select id, 'c5555555-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000002', 'dev@example.com', 100
  from public.coupons where code = 'CT-ONCE';
select is((select error from pg_temp.ev('CT-ONCE', 1000)), 'exhausted', 'total limit reached');

update public.orders set status = 'payment_failed' where id = 'c5555555-0000-0000-0000-000000000002';
select is((select error from pg_temp.ev('CT-ONCE', 1000)), 'exhausted', 'a failed payment keeps its use while it can be retried');
update public.orders set status = 'cancelled' where id = 'c5555555-0000-0000-0000-000000000002';
select is((select customer_uses from public.coupon_uses((select id from public.coupons where code = 'CT-ONCE'), null, 'dev@example.com')), 0::bigint,
  'a cancelled order gives its use back');

-- Only the server may evaluate coupons.
set local role anon;
select throws_ok($$ select * from public.evaluate_coupon('CT-PCT10', 1000) $$, '42501', null, 'anon cannot call evaluate_coupon');
reset role;
set local role authenticated;
select throws_ok($$ select * from public.coupon_uses(gen_random_uuid()) $$, '42501', null, 'customers cannot call coupon_uses');
reset role;

select * from finish();
rollback;
