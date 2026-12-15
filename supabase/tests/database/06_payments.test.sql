-- P4.6 Payment confirmation and failure.
begin;
create extension if not exists pgtap with schema extensions;
select plan(21);

insert into public.products (id, name, slug, sku, price_paise, status) values
  ('a3000000-0000-0000-0000-000000000001', 'Pay Tee', 'pay-tee', 'PAY-T', 100000, 'active');
insert into public.product_variants (id, product_id, sku, size, colour) values
  ('a4000000-0000-0000-0000-000000000001', 'a3000000-0000-0000-0000-000000000001', 'PAY-T-M', 'M', 'Black');
update public.inventory set on_hand = 5 where variant_id = 'a4000000-0000-0000-0000-000000000001';

create function pg_temp.place(token uuid, qty int) returns uuid language sql as $$
  select order_id from public.create_order(
    token, null, 'pay@example.com', '9876543210', '{}'::jsonb,
    jsonb_build_array(jsonb_build_object('variant_id', 'a4000000-0000-0000-0000-000000000001', 'quantity', qty, 'unit_price_paise', 100000)),
    100000 * qty, 0, 0, 0, 100000 * qty, true, 500)
$$;
create function pg_temp.stock() returns text language sql as $$
  select on_hand || '/' || reserved from public.inventory where variant_id = 'a4000000-0000-0000-0000-000000000001'
$$;

-- Order A: 2 units, paid after one failed attempt.
select pg_temp.place('b0000000-0000-0000-0000-000000000001', 2);
insert into public.payments (order_id, provider_order_id, amount_paise)
  select id, 'order_A', total_paise from public.orders where checkout_token = 'b0000000-0000-0000-0000-000000000001';
select is(pg_temp.stock(), '5/2', 'placing reserves');

select lives_ok($$ select public.record_payment_failure('order_A', 'pay_fail_1', 'BAD_REQUEST_ERROR', 'Card declined') $$, 'failure recorded');
select is((select status::text from public.orders where checkout_token = 'b0000000-0000-0000-0000-000000000001'), 'payment_failed', 'order shows the failure');
select is((select status::text || ' ' || error_code from public.payments where provider_order_id = 'order_A'), 'failed BAD_REQUEST_ERROR', 'payment shows the failure');
select is(pg_temp.stock(), '5/2', 'a failed payment keeps the reservation for a retry');

select throws_ok($$ select public.confirm_order_payment('order_A', 'pay_ok_1', 199999) $$, 'P0001', 'amount_mismatch', 'amount must match');
select throws_ok($$ select public.confirm_order_payment('order_nope', 'pay_x', 200000) $$, 'P0001', 'unknown_payment', 'unknown provider order');

select is(public.confirm_order_payment('order_A', 'pay_ok_1', 200000, 'upi'), 'confirmed', 'retry succeeds and confirms');
select is(pg_temp.stock(), '3/0', 'stock committed: off the shelf and out of the reservation');
select is((select sales_count from public.products where id = 'a3000000-0000-0000-0000-000000000001'), 2, 'sales counted');
select is((select status::text || ' ' || payment_status::text || ' ' || stock_state from public.orders where checkout_token = 'b0000000-0000-0000-0000-000000000001'),
  'confirmed captured committed', 'order confirmed');
select is((select provider_payment_id || ' ' || method || ' ' || (verified_at is not null)::text from public.payments where provider_order_id = 'order_A'),
  'pay_ok_1 upi true', 'payment keeps the id of the attempt that paid');
select is((select count(*)::int from public.order_status_history h join public.orders o on o.id = h.order_id
  where o.checkout_token = 'b0000000-0000-0000-0000-000000000001' and h.to_status = 'confirmed'), 1, 'status history logged');

-- Idempotent: callback and webhook may both arrive.
select is(public.confirm_order_payment('order_A', 'pay_ok_1', 200000), 'already_confirmed', 'second confirmation is a no-op');
select is(pg_temp.stock(), '3/0', 'stock not taken twice');
select lives_ok($$ select public.record_payment_failure('order_A', 'pay_late_fail', 'X', 'late failure event') $$, 'late failure event ignored');
select is((select status::text from public.orders where checkout_token = 'b0000000-0000-0000-0000-000000000001'), 'confirmed', 'a confirmed order is never failed');

-- Order B: reservation expired before the payment arrived.
select pg_temp.place('b0000000-0000-0000-0000-000000000002', 1);
insert into public.payments (order_id, provider_order_id, amount_paise)
  select id, 'order_B', total_paise from public.orders where checkout_token = 'b0000000-0000-0000-0000-000000000002';
update public.orders set reservation_expires_at = now() - interval '1 minute' where checkout_token = 'b0000000-0000-0000-0000-000000000002';
select public.release_expired_reservations();
select is(public.confirm_order_payment('order_B', 'pay_late', 100000), 'late_payment', 'payment after expiry is flagged for refund');
select is((select status::text || ' ' || payment_status::text from public.orders where checkout_token = 'b0000000-0000-0000-0000-000000000002'),
  'cancelled captured', 'order stays cancelled with the payment captured');
select is(pg_temp.stock(), '3/0', 'no stock taken for a late payment');

set local role authenticated;
select throws_ok($$ select public.confirm_order_payment('order_A', 'x', 1) $$, '42501', null, 'customers cannot confirm payments');
reset role;

select * from finish();
rollback;
