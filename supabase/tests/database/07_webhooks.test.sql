-- P4.7 Webhook idempotency, late-payment refunds, reconciliation candidates.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into public.products (id, name, slug, sku, price_paise, status) values
  ('a7000000-0000-0000-0000-000000000001', 'Hook Tee', 'hook-tee', 'HOOK-T', 100000, 'active');
insert into public.product_variants (id, product_id, sku, size, colour) values
  ('a8000000-0000-0000-0000-000000000001', 'a7000000-0000-0000-0000-000000000001', 'HOOK-T-M', 'M', 'Black');
update public.inventory set on_hand = 5 where variant_id = 'a8000000-0000-0000-0000-000000000001';

create function pg_temp.place(token uuid, provider_order text) returns uuid language plpgsql as $$
declare oid uuid;
begin
  select order_id into oid from public.create_order(
    token, null, 'hook@example.com', '9876543210', '{}'::jsonb,
    jsonb_build_array(jsonb_build_object('variant_id', 'a8000000-0000-0000-0000-000000000001', 'quantity', 1, 'unit_price_paise', 100000)),
    100000, 0, 0, 0, 100000, true, 500);
  insert into public.payments (order_id, provider_order_id, amount_paise) values (oid, provider_order, 100000);
  return oid;
end $$;

-- Idempotency.
select is(public.begin_payment_event('razorpay', 'evt_1', 'payment.captured', '{}'), 'process', 'a new event is processed');
select is(public.begin_payment_event('razorpay', 'evt_1', 'payment.captured', '{}'), 'process', 'an unfinished event is processed again on redelivery');
select lives_ok($$ select public.finish_payment_event('evt_1', null, null, true) $$, 'event finished');
select is(public.begin_payment_event('razorpay', 'evt_1', 'payment.captured', '{}'), 'duplicate', 'a processed event is not processed twice');
select is((select count(*)::int from public.payment_events where provider_event_id = 'evt_1'), 1, 'stored once');
select lives_ok($$ select public.begin_payment_event('razorpay', 'evt_2', 'payment.captured', '{}');
                   select public.finish_payment_event('evt_2', null, 'amount_mismatch', true) $$, 'permanent error recorded');
select is((select error || ' ' || (processed_at is not null)::text from public.payment_events where provider_event_id = 'evt_2'),
  'amount_mismatch true', 'kept for staff, not retried');

-- Late payment is refunded: cancelled -> refund_initiated -> refunded.
select pg_temp.place('c1000000-0000-0000-0000-000000000001', 'order_late');
update public.orders set reservation_expires_at = now() - interval '1 minute' where checkout_token = 'c1000000-0000-0000-0000-000000000001';
select public.release_expired_reservations();
select is(public.confirm_order_payment('order_late', 'pay_late', 100000), 'late_payment', 'late payment detected');
select lives_ok($$ select public.mark_payment_refund('order_late', 'rfnd_1') $$, 'refund requested');
select is((select o.status::text || ' ' || o.payment_status::text || ' ' || p.status::text from public.orders o join public.payments p on p.order_id = o.id
  where p.provider_order_id = 'order_late'), 'refund_initiated refund_pending refund_pending', 'refund in progress');
select lives_ok($$ select public.mark_payment_refunded('rfnd_1'); select public.mark_payment_refunded('rfnd_1') $$, 'refund completed (twice is fine)');
select is((select o.status::text || ' ' || p.status::text from public.orders o join public.payments p on p.order_id = o.id
  where p.provider_order_id = 'order_late'), 'refunded refunded', 'order and payment refunded');

-- Reconciliation candidates: unsettled payments older than the grace period.
select pg_temp.place('c1000000-0000-0000-0000-000000000002', 'order_stale');
update public.payments set created_at = now() - interval '10 minutes' where provider_order_id = 'order_stale';
select pg_temp.place('c1000000-0000-0000-0000-000000000003', 'order_fresh');
select is((select array_agg(provider_order_id order by provider_order_id) from public.payments_to_reconcile(5, 50)
  where provider_order_id in ('order_stale', 'order_fresh', 'order_late')), array['order_stale'], 'only stale, unsettled payments are checked');

set local role anon;
select throws_ok($$ select public.begin_payment_event('razorpay', 'evt_x', 'x', '{}') $$, '42501', null, 'the public cannot record events');
reset role;

select * from finish();
rollback;
