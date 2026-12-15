-- P5.2 Dashboard figures: staff only, and each figure follows its definition.
-- Assertions compare against a baseline so other rows in the database do not matter.
begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

insert into auth.users (id, email, aud, role) values
  ('d5000000-0000-0000-0000-000000000001', 'dash-customer@example.com', 'authenticated', 'authenticated'),
  ('d5000000-0000-0000-0000-000000000002', 'dash-staff@example.com', 'authenticated', 'authenticated');
insert into public.user_roles (user_id, role) values ('d5000000-0000-0000-0000-000000000002', 'staff');

insert into public.products (id, name, slug, sku, price_paise, status) values
  ('d6000000-0000-0000-0000-000000000001', 'Dash Tee', 'dash-tee', 'DASH-T', 100000, 'active');
insert into public.product_variants (id, product_id, sku, size, colour) values
  ('d7000000-0000-0000-0000-000000000001', 'd6000000-0000-0000-0000-000000000001', 'DASH-T-M', 'M', 'Black'),
  ('d7000000-0000-0000-0000-000000000002', 'd6000000-0000-0000-0000-000000000001', 'DASH-T-L', 'L', 'Black');
update public.inventory set on_hand = 20 where variant_id = 'd7000000-0000-0000-0000-000000000001';
update public.inventory set on_hand = 2 where variant_id = 'd7000000-0000-0000-0000-000000000002';

create function pg_temp.place(token uuid, qty int, provider text, paid boolean, placed timestamptz) returns uuid language plpgsql as $$
declare oid uuid;
begin
  select order_id into oid from public.create_order(
    token, null, 'dash@example.com', '9876543210', '{}'::jsonb,
    jsonb_build_array(jsonb_build_object('variant_id', 'd7000000-0000-0000-0000-000000000001', 'quantity', qty, 'unit_price_paise', 100000)),
    100000 * qty, 0, 0, 0, 100000 * qty, true, 500);
  insert into public.payments (order_id, provider, provider_order_id, amount_paise) values (oid, provider, 'dash_' || token, 100000 * qty);
  if paid then perform public.confirm_order_payment('dash_' || token, 'pay_' || token, 100000 * qty); end if;
  update public.orders set created_at = placed where id = oid;
  return oid;
end $$;

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;
grant execute on function pg_temp.act_as(uuid) to authenticated;

create temp table snap (name text primary key, data jsonb);
grant all on snap to authenticated;

select pg_temp.act_as('d5000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.admin_dashboard(30) $$, 'P0001', 'forbidden', 'customers cannot read the dashboard');
reset role;

select pg_temp.act_as('d5000000-0000-0000-0000-000000000002');
insert into snap values ('before', public.admin_dashboard(7));
reset role;

-- A new customer account and a new staff account.
insert into auth.users (id, email, aud, role) values
  ('d5000000-0000-0000-0000-000000000003', 'dash-new-customer@example.com', 'authenticated', 'authenticated'),
  ('d5000000-0000-0000-0000-000000000004', 'dash-new-staff@example.com', 'authenticated', 'authenticated');
insert into public.user_roles (user_id, role) values ('d5000000-0000-0000-0000-000000000004', 'staff');

-- Today (India time), at noon IST.
select pg_temp.place('e1000000-0000-0000-0000-000000000001', 2, 'razorpay', true, date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata' + interval '6 hours 30 minutes');
select pg_temp.place('e1000000-0000-0000-0000-000000000002', 1, 'mock', true, date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata' + interval '6 hours 30 minutes');
-- Unpaid, holding stock.
select pg_temp.place('e1000000-0000-0000-0000-000000000003', 1, 'razorpay', false, now());
-- Paid then cancelled: not a sale.
select pg_temp.place('e1000000-0000-0000-0000-000000000004', 1, 'razorpay', true, now());
update public.orders set status = 'cancelled', stock_state = 'released', cancellation_reason = 'test' where checkout_token = 'e1000000-0000-0000-0000-000000000004';
-- Previous period (10 days ago), shipped.
select pg_temp.place('e1000000-0000-0000-0000-000000000005', 3, 'razorpay', true, now() - interval '10 days');
update public.orders set status = 'processing' where checkout_token = 'e1000000-0000-0000-0000-000000000005';
update public.orders set status = 'packed' where checkout_token = 'e1000000-0000-0000-0000-000000000005';
update public.orders set status = 'shipped' where checkout_token = 'e1000000-0000-0000-0000-000000000005';
-- The L size is at its threshold (2 <= 3).

select pg_temp.act_as('d5000000-0000-0000-0000-000000000002');
insert into snap values ('after', public.admin_dashboard(7));
reset role;

create function pg_temp.diff(key text) returns bigint language sql as $$
  select (select (data ->> key)::bigint from snap where name = 'after') - (select (data ->> key)::bigint from snap where name = 'before')
$$;

select is(pg_temp.diff('revenue_paise'), 300000::bigint, 'revenue counts today''s two paid orders only');
select is(pg_temp.diff('orders'), 2::bigint, 'cancelled and unpaid orders are not sales');
select is(pg_temp.diff('previous_revenue_paise'), 300000::bigint, 'the earlier sale is in the previous period');
select is(pg_temp.diff('mock_orders'), 1::bigint, 'test/mock payments are counted separately');
select is(pg_temp.diff('to_fulfil'), 2::bigint, 'paid, unshipped orders need fulfilling');
select is(pg_temp.diff('in_transit'), 1::bigint, 'shipped orders are in transit');
select is(pg_temp.diff('awaiting_payment'), 1::bigint, 'unpaid orders holding stock');
select is(pg_temp.diff('customers'), 1::bigint, 'the new customer counts; the new staff member does not');
select is(pg_temp.diff('new_customers'), 1::bigint, 'and is new in this period');
select is((select jsonb_array_length(data -> 'daily') from snap where name = 'after'), 7, 'one entry per day');
select is((select (data -> 'daily' -> 6 ->> 'revenue_paise')::bigint - (select (data -> 'daily' -> 6 ->> 'revenue_paise')::bigint from snap where name = 'before')
           from snap where name = 'after'), 300000::bigint, 'today''s bucket holds today''s sales');
select is((select (b ->> 'units')::int from snap, jsonb_array_elements(data -> 'best_sellers') b where name = 'after' and b ->> 'name' = 'Dash Tee'), 3,
  'best sellers count units sold in the period');
select ok((select bool_or(l ->> 'sku' = 'DASH-T-L') from snap, jsonb_array_elements(data -> 'low_stock') l where name = 'after')
          or (select (data ->> 'low_stock_total')::int > 10 from snap where name = 'after'), 'a size at its threshold is low stock');
select is((select data ->> 'days' from snap where name = 'after'), '7', 'the period asked for');

select * from finish();
rollback;
