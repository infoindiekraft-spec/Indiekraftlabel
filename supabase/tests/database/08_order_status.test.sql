-- P4.8 Order status machine: staff-only fulfilment moves, payment states protected, stock returned.
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

insert into auth.users (id, email, aud, role) values
  ('b1000000-0000-0000-0000-000000000001', 'shopper-sm@example.com', 'authenticated', 'authenticated'),
  ('b1000000-0000-0000-0000-000000000002', 'staff-sm@example.com', 'authenticated', 'authenticated');
insert into public.user_roles (user_id, role) values ('b1000000-0000-0000-0000-000000000002', 'staff');

insert into public.products (id, name, slug, sku, price_paise, status) values
  ('b2000000-0000-0000-0000-000000000001', 'Machine Tee', 'machine-tee', 'MACH-T', 100000, 'active');
insert into public.product_variants (id, product_id, sku, size, colour) values
  ('b3000000-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000001', 'MACH-T-M', 'M', 'Black');
update public.inventory set on_hand = 10 where variant_id = 'b3000000-0000-0000-0000-000000000001';

-- Places an order for qty units; paid orders are confirmed through the payment function.
create function pg_temp.place(token uuid, qty int, paid boolean) returns uuid language plpgsql as $$
declare oid uuid;
begin
  select order_id into oid from public.create_order(
    token, 'b1000000-0000-0000-0000-000000000001', 'shopper-sm@example.com', '9876543210', '{}'::jsonb,
    jsonb_build_array(jsonb_build_object('variant_id', 'b3000000-0000-0000-0000-000000000001', 'quantity', qty, 'unit_price_paise', 100000)),
    100000 * qty, 0, 0, 0, 100000 * qty, true, 500);
  insert into public.payments (order_id, provider_order_id, amount_paise) values (oid, 'sm_' || token, 100000 * qty);
  if paid then
    perform public.confirm_order_payment('sm_' || token, 'pay_' || token, 100000 * qty);
  end if;
  return oid;
end $$;

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;
grant execute on function pg_temp.act_as(uuid) to authenticated;

create function pg_temp.stock() returns text language sql as $$
  select on_hand || '/' || reserved from public.inventory where variant_id = 'b3000000-0000-0000-0000-000000000001'
$$;
grant execute on function pg_temp.stock() to authenticated;

select pg_temp.place('d1000000-0000-0000-0000-000000000001', 2, true);   -- paid: walked through fulfilment
select pg_temp.place('d1000000-0000-0000-0000-000000000002', 1, true);   -- paid: cancelled by staff
select pg_temp.place('d1000000-0000-0000-0000-000000000003', 3, false);  -- unpaid: cancelled by staff
select is(pg_temp.stock(), '7/3', 'two paid orders left the shelf, one unpaid order holds 3');

-- Who may call it.
create temp table ids as select checkout_token, id from public.orders where checkout_token::text like 'd1000000-%';
grant select on ids to authenticated;
select pg_temp.act_as('b1000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.transition_order_status((select id from ids where checkout_token = 'd1000000-0000-0000-0000-000000000001'), 'processing') $$,
  'P0001', 'forbidden', 'a customer cannot move an order');
reset role;
set local role anon;
select throws_ok($$ select public.transition_order_status(gen_random_uuid(), 'processing') $$, '42501', null, 'the public cannot call it');
reset role;

-- Fulfilment, as staff.
select pg_temp.act_as('b1000000-0000-0000-0000-000000000002');
select is(public.transition_order_status((select id from ids where checkout_token = 'd1000000-0000-0000-0000-000000000001'), 'processing', 'Picked'),
  'processing'::public.order_status, 'confirmed -> processing');
select is(public.transition_order_status((select id from ids where checkout_token = 'd1000000-0000-0000-0000-000000000001'), 'processing'),
  'processing'::public.order_status, 'repeating a move is a no-op');
select throws_ok($$ select public.transition_order_status((select id from ids where checkout_token = 'd1000000-0000-0000-0000-000000000001'), 'delivered') $$,
  'P0001', 'transition_not_allowed', 'cannot skip from processing to delivered');
select throws_ok($$ select public.transition_order_status((select id from ids where checkout_token = 'd1000000-0000-0000-0000-000000000001'), 'confirmed') $$,
  'P0001', 'payment_managed', 'payment states are not staff moves');
select throws_ok($$ select public.transition_order_status((select id from ids where checkout_token = 'd1000000-0000-0000-0000-000000000001'), 'refunded') $$,
  'P0001', 'payment_managed', 'refunds go through the payment functions');
select throws_ok($$ select public.transition_order_status(gen_random_uuid(), 'packed') $$, 'P0001', 'not_found', 'unknown order');
select lives_ok($$
  select public.transition_order_status((select id from ids where checkout_token = 'd1000000-0000-0000-0000-000000000001'), 'packed');
  select public.transition_order_status((select id from ids where checkout_token = 'd1000000-0000-0000-0000-000000000001'), 'shipped');
  select public.transition_order_status((select id from ids where checkout_token = 'd1000000-0000-0000-0000-000000000001'), 'out_for_delivery');
  select public.transition_order_status((select id from ids where checkout_token = 'd1000000-0000-0000-0000-000000000001'), 'delivered');
$$, 'packed -> shipped -> out for delivery -> delivered');
select throws_ok($$ select public.transition_order_status((select id from ids where checkout_token = 'd1000000-0000-0000-0000-000000000001'), 'cancelled', 'Too late') $$,
  'P0001', 'transition_not_allowed', 'a delivered order cannot be cancelled');
select is(public.transition_order_status((select id from ids where checkout_token = 'd1000000-0000-0000-0000-000000000001'), 'return_requested', 'Too small'),
  'return_requested'::public.order_status, 'delivered -> return requested');

-- Cancellation.
select throws_ok($$ select public.transition_order_status((select id from ids where checkout_token = 'd1000000-0000-0000-0000-000000000002'), 'cancelled', '  ') $$,
  'P0001', 'reason_required', 'cancelling needs a reason');
select is(public.transition_order_status((select id from ids where checkout_token = 'd1000000-0000-0000-0000-000000000002'), 'cancelled', 'Customer asked'),
  'cancelled'::public.order_status, 'paid order cancelled');
select is(public.transition_order_status((select id from ids where checkout_token = 'd1000000-0000-0000-0000-000000000003'), 'cancelled', 'Duplicate order'),
  'cancelled'::public.order_status, 'unpaid order cancelled');
reset role;

select is(pg_temp.stock(), '8/0', 'paid units back on the shelf, unpaid reservation released');
select is((select sales_count from public.products where id = 'b2000000-0000-0000-0000-000000000001'), 2, 'the cancelled sale is uncounted');
select is((select stock_state || ' ' || cancellation_reason || ' ' || (cancelled_at is not null)::text from public.orders
  where checkout_token = 'd1000000-0000-0000-0000-000000000002'), 'released Customer asked true', 'cancellation recorded');

-- History: each move logged once, with who and why.
select set_eq($$ select h.to_status::text from public.order_status_history h join ids on ids.id = h.order_id
  where ids.checkout_token = 'd1000000-0000-0000-0000-000000000001' $$,
  array['pending_payment', 'confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery', 'delivered', 'return_requested'],
  'every move is in the history, once');
select is((select note || ' ' || (changed_by = 'b1000000-0000-0000-0000-000000000002')::text from public.order_status_history h join ids on ids.id = h.order_id
  where ids.checkout_token = 'd1000000-0000-0000-0000-000000000001' and to_status = 'processing'), 'Picked true', 'note and staff member recorded');
select is((select count(*)::int from public.order_status_history h join ids on ids.id = h.order_id
  where ids.checkout_token = 'd1000000-0000-0000-0000-000000000001' and to_status = 'packed' and note is not null), 0,
  'a note does not leak into the next move');

-- The trigger still guards direct writes.
select throws_ok($$ update public.orders set status = 'shipped' where checkout_token = 'd1000000-0000-0000-0000-000000000003' $$,
  '23514', null, 'a cancelled order cannot be shipped by a direct update');

select * from finish();
rollback;
