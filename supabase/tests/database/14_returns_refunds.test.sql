-- P5.6 Orders in the admin: tracking, returns, refunds and customers.
begin;
create extension if not exists pgtap with schema extensions;
select plan(33);

insert into auth.users (id, email, aud, role) values
  ('fc000000-0000-0000-0000-000000000001', 'ret-customer@example.com', 'authenticated', 'authenticated'),
  ('fc000000-0000-0000-0000-000000000002', 'ret-staff@example.com', 'authenticated', 'authenticated'),
  ('fc000000-0000-0000-0000-000000000003', 'ret-admin@example.com', 'authenticated', 'authenticated'),
  ('fc000000-0000-0000-0000-000000000004', 'ret-other@example.com', 'authenticated', 'authenticated');
insert into public.user_roles (user_id, role) values
  ('fc000000-0000-0000-0000-000000000002', 'staff'), ('fc000000-0000-0000-0000-000000000003', 'admin');

insert into public.products (id, name, slug, sku, price_paise) values ('fd000000-0000-0000-0000-000000000001', 'Ret Shirt', 'ret-shirt', 'RET-SH', 100000);
insert into public.product_variants (id, product_id, sku, size, colour) values
  ('fe000000-0000-0000-0000-000000000001', 'fd000000-0000-0000-0000-000000000001', 'RET-SH-M', 'M', 'Black');
update public.inventory set on_hand = 5 where variant_id = 'fe000000-0000-0000-0000-000000000001';

-- A paid order: 2 shirts with a ₹200 discount on that line, plus one more shirt. Prices include GST.
insert into public.orders (id, user_id, email, phone, shipping_address, subtotal_paise, discount_paise, total_paise, tax_inclusive, gst_rate_bp, stock_state)
values ('ff000000-0000-0000-0000-000000000001', 'fc000000-0000-0000-0000-000000000001', 'ret-customer@example.com', '9876543210',
        '{"name": "Ret Customer"}', 300000, 20000, 280000, true, 500, 'committed');
insert into public.order_items (id, order_id, variant_id, product_id, product_name, sku, size, colour, unit_price_paise, quantity, line_total_paise, discount_paise) values
  ('ff100000-0000-0000-0000-000000000001', 'ff000000-0000-0000-0000-000000000001', 'fe000000-0000-0000-0000-000000000001', 'fd000000-0000-0000-0000-000000000001', 'Ret Shirt', 'RET-SH-M', 'M', 'Black', 100000, 2, 200000, 20000),
  ('ff100000-0000-0000-0000-000000000002', 'ff000000-0000-0000-0000-000000000001', 'fe000000-0000-0000-0000-000000000001', 'fd000000-0000-0000-0000-000000000001', 'Ret Shirt', 'RET-SH-M', 'M', 'Black', 100000, 1, 100000, 0);
insert into public.payments (id, order_id, provider, provider_order_id, provider_payment_id, amount_paise, status)
values ('ff200000-0000-0000-0000-000000000001', 'ff000000-0000-0000-0000-000000000001', 'mock', 'mock_order_ret1', 'mock_pay_ret1', 280000, 'captured');
update public.orders set status = 'confirmed', payment_status = 'captured' where id = 'ff000000-0000-0000-0000-000000000001';

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;
grant execute on function pg_temp.act_as(uuid) to authenticated;
create function pg_temp.order_state() returns text language sql security definer as $$
  select status || '/' || payment_status from public.orders where id = 'ff000000-0000-0000-0000-000000000001'
$$;
grant execute on function pg_temp.order_state() to authenticated;
create function pg_temp.audits(p_action text) returns int language sql security definer as $$
  -- Only this test's rows (the whole test runs in one transaction, so now() is fixed).
  select count(*)::int from public.audit_logs where action = p_action and created_at >= now()
$$;
grant execute on function pg_temp.audits(text) to authenticated;

-- Staff ship it with tracking; the shipment follows the order.
select pg_temp.act_as('fc000000-0000-0000-0000-000000000002');
select throws_ok($$ insert into public.shipments (order_id, provider, courier, awb, tracking_url)
                    values ('ff000000-0000-0000-0000-000000000001', 'manual', 'Courier', 'RETAWB1', 'http://track.example/1') $$,
  '23514', null, 'tracking links must be https');
insert into public.shipments (id, order_id, provider, courier, awb, tracking_url, status)
values ('ff300000-0000-0000-0000-000000000001', 'ff000000-0000-0000-0000-000000000001', 'manual', 'Courier', 'RETAWB1', 'https://track.example/1', 'created');
select public.transition_order_status('ff000000-0000-0000-0000-000000000001', 'processing');
select public.transition_order_status('ff000000-0000-0000-0000-000000000001', 'packed');
select public.transition_order_status('ff000000-0000-0000-0000-000000000001', 'shipped');
select is((select status::text || '/' || (shipped_at is not null)::text from public.shipments where id = 'ff300000-0000-0000-0000-000000000001'),
  'in_transit/true', 'shipping the order puts the shipment in transit');
select public.transition_order_status('ff000000-0000-0000-0000-000000000001', 'delivered');
select is((select status::text || '/' || (delivered_at is not null)::text from public.shipments where id = 'ff300000-0000-0000-0000-000000000001'),
  'delivered/true', 'delivering the order delivers the shipment');
reset role;

-- Customers can't request returns online until the store has a return window.
update public.store_settings set return_window_days = null;
select pg_temp.act_as('fc000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.request_return('ff000000-0000-0000-0000-000000000001',
  '[{"order_item_id": "ff100000-0000-0000-0000-000000000001", "quantity": 1}]', 'Too small') $$,
  'P0001', 'returns_closed', 'no return window set: online requests closed');
reset role;
update public.store_settings set return_window_days = 1;
update public.order_status_history set created_at = now() - interval '5 days'
 where order_id = 'ff000000-0000-0000-0000-000000000001' and to_status = 'delivered';
select pg_temp.act_as('fc000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.request_return('ff000000-0000-0000-0000-000000000001',
  '[{"order_item_id": "ff100000-0000-0000-0000-000000000001", "quantity": 1}]', 'Too small') $$,
  'P0001', 'window_closed', 'requests after the window are refused');
reset role;
update public.store_settings set return_window_days = 30;

select pg_temp.act_as('fc000000-0000-0000-0000-000000000004');
select throws_ok($$ select public.request_return('ff000000-0000-0000-0000-000000000001',
  '[{"order_item_id": "ff100000-0000-0000-0000-000000000001", "quantity": 1}]', 'Not mine') $$,
  'P0001', 'not_found', 'nobody can request a return on someone else''s order');
reset role;

select pg_temp.act_as('fc000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.request_return('ff000000-0000-0000-0000-000000000001',
  '[{"order_item_id": "ff100000-0000-0000-0000-000000000002", "quantity": 2}]', 'Too small') $$,
  'P0001', 'bad_items', 'more than was bought is refused');
select throws_ok($$ select public.request_return('ff000000-0000-0000-0000-000000000001',
  '[{"order_item_id": "ff100000-0000-0000-0000-000000000001", "quantity": 1}]', '') $$,
  'P0001', 'reason_required', 'a reason is needed');
select is(public.request_return('ff000000-0000-0000-0000-000000000001',
  '[{"order_item_id": "ff100000-0000-0000-0000-000000000001", "quantity": 1}]', 'Too small'), 1, 'the customer requests one shirt back');
select is(pg_temp.order_state(), 'return_requested/captured', 'the order waits on the return');
select is((select refund_amount_paise from public.returns where order_item_id = 'ff100000-0000-0000-0000-000000000001'), 90000::bigint,
  'the suggested refund is the shirt''s share after its discount');
select throws_ok($$ select public.request_return('ff000000-0000-0000-0000-000000000001',
  '[{"order_item_id": "ff100000-0000-0000-0000-000000000001", "quantity": 1}]', 'Again') $$,
  'P0001', 'already_open', 'one open return per item');
select throws_ok($$ select public.admin_decide_return((select id from public.returns where order_item_id = 'ff100000-0000-0000-0000-000000000001'), 'approved') $$,
  'P0001', 'forbidden', 'customers cannot approve returns');
reset role;

-- Staff approve and receive it; it goes back into stock.
select pg_temp.act_as('fc000000-0000-0000-0000-000000000002');
select is(public.admin_decide_return((select id from public.returns where order_item_id = 'ff100000-0000-0000-0000-000000000001'), 'approved', 'Pickup booked'),
  'approved'::public.return_status, 'staff approve the return');
select throws_ok($$ select public.admin_decide_return((select id from public.returns where order_item_id = 'ff100000-0000-0000-0000-000000000001'), 'rejected') $$,
  'P0001', 'transition_not_allowed', 'an approved return cannot then be rejected');
select public.admin_decide_return((select id from public.returns where order_item_id = 'ff100000-0000-0000-0000-000000000001'), 'received', 'Arrived unworn', true);
select is((select on_hand from public.inventory where variant_id = 'fe000000-0000-0000-0000-000000000001'), 6, 'the returned shirt is back in stock');
select is(pg_temp.order_state(), 'returned/captured', 'with nothing else open, the order is returned');
select is(pg_temp.audits('return.received'), 1, 'return decisions are logged');

-- Refunds are for admins.
select throws_ok($$ select * from public.admin_refund_check('ff000000-0000-0000-0000-000000000001') $$,
  'P0001', 'forbidden', 'staff cannot refund');
reset role;

select pg_temp.act_as('fc000000-0000-0000-0000-000000000003');
select is((select refundable_paise from public.admin_refund_check('ff000000-0000-0000-0000-000000000001')), 280000::bigint, 'the whole payment can be refunded');
select throws_ok($$ select public.admin_record_refund('ff000000-0000-0000-0000-000000000001', 'mock_rfnd_x1', 280001, 'Too much') $$,
  'P0001', 'too_much', 'no more than was paid');
select throws_ok($$ select public.admin_record_refund('ff000000-0000-0000-0000-000000000001', 'mock_rfnd_x1', 1000, 'Wrong return',
  array['ff100000-0000-0000-0000-000000000001']::uuid[]) $$, 'P0001', 'bad_returns', 'only received returns of this order can be linked');
select lives_ok($$ select public.admin_record_refund('ff000000-0000-0000-0000-000000000001', 'mock_rfnd_ret1', 90000, 'Returned shirt',
  array(select id from public.returns where order_item_id = 'ff100000-0000-0000-0000-000000000001'), true) $$, 'an admin refunds the returned shirt');
select is(pg_temp.order_state(), 'refund_initiated/refund_pending', 'the order shows the refund under way');
select is((select refundable_paise from public.admin_refund_check('ff000000-0000-0000-0000-000000000001')), 190000::bigint, 'what is left to refund goes down');
select throws_ok($$ select public.admin_record_refund('ff000000-0000-0000-0000-000000000001', 'mock_rfnd_ret1', 1000, 'Twice') $$,
  'P0001', 'duplicate_refund', 'a refund id is recorded once');
select is(pg_temp.audits('order.refund'), 1, 'refunds are logged');
reset role;

-- The provider confirms it (webhook; service role).
select public.mark_payment_refunded('mock_rfnd_ret1');
select public.mark_payment_refunded('mock_rfnd_ret1');
select is(pg_temp.order_state(), 'refunded/partially_refunded', 'completed: the order is refunded, the payment partly');
select is((select status::text from public.returns where order_item_id = 'ff100000-0000-0000-0000-000000000001'), 'refunded', 'the return is marked refunded');

-- Customers in the admin.
select pg_temp.act_as('fc000000-0000-0000-0000-000000000002');
select is((select orders || '/' || spent_paise from public.admin_customers(p_user_id => 'fc000000-0000-0000-0000-000000000001')),
  '1/190000', 'spend counts paid orders less completed refunds');
select is((select count(*)::int from public.admin_customers('ret-customer')), 1, 'customers can be found by email');
reset role;
select pg_temp.act_as('fc000000-0000-0000-0000-000000000001');
select throws_ok($$ select * from public.admin_customers() $$, 'P0001', 'forbidden', 'customers cannot list customers');
select is((select count(*)::int from public.refunds), 1, 'customers see the refunds on their own orders');
reset role;

select * from finish();
rollback;
