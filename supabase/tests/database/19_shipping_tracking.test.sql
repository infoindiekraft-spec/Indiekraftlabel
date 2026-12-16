-- P7.3 Courier shipments: one live shipment per order, tracking updates and the order following.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

insert into public.orders (id, order_number, email, phone, shipping_address, subtotal_paise, total_paise, tax_inclusive, gst_rate_bp)
values
  ('fd000000-0000-0000-0000-000000000001', 'IK-2026-980001', 'ship@example.com', '+919876543210', '{"city": "Pune", "pincode": "411001"}', 100000, 100000, true, 500),
  ('fd000000-0000-0000-0000-000000000002', 'IK-2026-980002', 'ship2@example.com', '+919876543211', '{"city": "Pune", "pincode": "411001"}', 100000, 100000, true, 500);
update public.orders set status = 'confirmed' where id in ('fd000000-0000-0000-0000-000000000001', 'fd000000-0000-0000-0000-000000000002');

-- One live courier shipment per order --------------------------------------------------------
insert into public.shipments (id, order_id, provider, status, awb, is_mock)
values ('fd100000-0000-0000-0000-000000000001', 'fd000000-0000-0000-0000-000000000001', 'shiprocket', 'pickup_scheduled', 'AWB980001', false);
select throws_ok($$ insert into public.shipments (order_id, provider, status) values ('fd000000-0000-0000-0000-000000000001', 'shiprocket', 'pending') $$,
  '23505', null, 'an order cannot get a second live courier shipment');
select lives_ok($$ insert into public.shipments (order_id, provider, status, awb) values ('fd000000-0000-0000-0000-000000000001', 'manual', 'created', 'MANUAL980001') $$,
  'manual tracking rows are separate');
insert into public.shipments (id, order_id, provider, status) values ('fd100000-0000-0000-0000-000000000002', 'fd000000-0000-0000-0000-000000000002', 'mock', 'cancelled');
select lives_ok($$ insert into public.shipments (id, order_id, provider, status, awb, is_mock) values ('fd100000-0000-0000-0000-000000000003', 'fd000000-0000-0000-0000-000000000002', 'mock', 'created', 'MOCKAWB980002', true) $$,
  'a cancelled shipment does not block booking again');

-- Who may apply tracking ----------------------------------------------------------------------
set local role authenticated;
select throws_ok($$ select public.apply_shipment_tracking('fd100000-0000-0000-0000-000000000001', 'delivered') $$, '42501', null,
  'customers and staff sessions cannot write tracking directly');
reset role;
set local role anon;
select throws_ok($$ select public.apply_shipment_tracking('fd100000-0000-0000-0000-000000000001', 'delivered') $$, '42501', null,
  'visitors cannot write tracking');
reset role;

select throws_ok($$ select public.apply_shipment_tracking((select id from public.shipments where awb = 'MANUAL980001'), 'delivered') $$,
  'P0001', 'not_found', 'manual shipments are not updated by courier tracking');

-- In transit: the order steps up to shipped, with history --------------------------------------
select is(
  public.apply_shipment_tracking('fd100000-0000-0000-0000-000000000001', 'in_transit', 'Courier A', '2026-12-20', null, 'https://track.example.com/AWB980001',
    '[{"at": "2026-12-17T09:00:00+05:30", "status": "picked_up", "activity": "Picked up", "location": "Mumbai"},
      {"at": "2026-12-17T14:00:00+05:30", "status": "in_transit", "activity": "Reached hub", "location": "Pune"},
      {"at": "not a time", "status": "in_transit", "activity": "Bad scan"},
      {"status": "in_transit", "activity": "No time"}]'::jsonb),
  'in_transit'::public.shipment_status, 'returns the new status');
select is((select status from public.orders where id = 'fd000000-0000-0000-0000-000000000001'), 'shipped'::public.order_status,
  'a confirmed order moves to shipped when the parcel is in transit');
select results_eq(
  $$ select to_status::text, note from public.order_status_history where order_id = 'fd000000-0000-0000-0000-000000000001' and note = 'Courier update' order by created_at, to_status $$,
  $$ values ('packed', 'Courier update'), ('processing', 'Courier update'), ('shipped', 'Courier update') $$,
  'it steps through processing and packed, each noted as a courier update');
select is((select count(*)::int from public.shipment_events where shipment_id = 'fd100000-0000-0000-0000-000000000001'), 2,
  'scans are stored; scans without a usable time are skipped');
select ok((select shipped_at is not null and courier = 'Courier A' and estimated_delivery = '2026-12-20' and tracking_url = 'https://track.example.com/AWB980001'
             from public.shipments where id = 'fd100000-0000-0000-0000-000000000001'),
  'courier, expected date, https tracking link and shipped time are kept');

-- Repeats and late, older updates change nothing ------------------------------------------------
select public.apply_shipment_tracking('fd100000-0000-0000-0000-000000000001', 'pickup_scheduled', null, null, null, 'http://insecure.example.com',
  '[{"at": "2026-12-17T09:00:00+05:30", "status": "picked_up", "activity": "Picked up", "location": "Mumbai"}]'::jsonb);
select is((select status from public.shipments where id = 'fd100000-0000-0000-0000-000000000001'), 'in_transit'::public.shipment_status,
  'an older status arriving late does not move the shipment back');
select is((select count(*)::int from public.shipment_events where shipment_id = 'fd100000-0000-0000-0000-000000000001'), 2,
  'the same scan is stored once');
select is((select tracking_url from public.shipments where id = 'fd100000-0000-0000-0000-000000000001'), 'https://track.example.com/AWB980001',
  'a non-https tracking link is ignored');
select is(public.apply_shipment_tracking('fd100000-0000-0000-0000-000000000001'), 'in_transit'::public.shipment_status,
  'an update with no status keeps the current one');

-- Failed attempt, out for delivery, delivered ----------------------------------------------------
select public.apply_shipment_tracking('fd100000-0000-0000-0000-000000000001', 'out_for_delivery');
select is((select status from public.orders where id = 'fd000000-0000-0000-0000-000000000001'), 'out_for_delivery'::public.order_status,
  'out for delivery moves the order too');
select public.apply_shipment_tracking('fd100000-0000-0000-0000-000000000001', 'failed_delivery');
select ok((select status = 'failed_delivery' and attention like 'Delivery attempt failed%' from public.shipments where id = 'fd100000-0000-0000-0000-000000000001'),
  'a failed attempt is flagged for staff');
select is((select status from public.orders where id = 'fd000000-0000-0000-0000-000000000001'), 'out_for_delivery'::public.order_status,
  'a failed attempt does not move the order back');
select public.apply_shipment_tracking('fd100000-0000-0000-0000-000000000001', 'delivered', null, null, '2026-12-19T15:30:00+05:30');
select ok((select status = 'delivered' and attention is null and delivered_at = '2026-12-19T15:30:00+05:30'::timestamptz
             from public.shipments where id = 'fd100000-0000-0000-0000-000000000001'),
  'delivery is recorded with the courier''s time and the flag clears');
select is((select status from public.orders where id = 'fd000000-0000-0000-0000-000000000001'), 'delivered'::public.order_status,
  'the order is delivered');
select public.apply_shipment_tracking('fd100000-0000-0000-0000-000000000001', 'rto_initiated');
select is((select status from public.shipments where id = 'fd100000-0000-0000-0000-000000000001'), 'delivered'::public.shipment_status,
  'a delivered shipment stays delivered');

-- Straight from packed to delivered; returns to origin and cancelled orders ---------------------
select public.apply_shipment_tracking('fd100000-0000-0000-0000-000000000003', 'delivered');
select is((select status from public.orders where id = 'fd000000-0000-0000-0000-000000000002'), 'delivered'::public.order_status,
  'a delivery reported in one go walks the order to delivered');

insert into public.orders (id, order_number, email, phone, shipping_address, subtotal_paise, total_paise, tax_inclusive, gst_rate_bp)
values ('fd000000-0000-0000-0000-000000000003', 'IK-2026-980003', 'ship3@example.com', '+919876543212', '{"city": "Pune"}', 100000, 100000, true, 500);
update public.orders set status = 'confirmed' where id = 'fd000000-0000-0000-0000-000000000003';
update public.orders set status = 'cancelled', cancellation_reason = 'test' where id = 'fd000000-0000-0000-0000-000000000003';
insert into public.shipments (id, order_id, provider, status, awb) values ('fd100000-0000-0000-0000-000000000004', 'fd000000-0000-0000-0000-000000000003', 'shiprocket', 'pickup_scheduled', 'AWB980003');
select public.apply_shipment_tracking('fd100000-0000-0000-0000-000000000004', 'in_transit');
select is((select status from public.orders where id = 'fd000000-0000-0000-0000-000000000003'), 'cancelled'::public.order_status,
  'a cancelled order is never moved by courier updates');
select public.apply_shipment_tracking('fd100000-0000-0000-0000-000000000004', 'rto_delivered');
select ok((select status = 'rto_delivered' and attention like 'Returned to the store%' from public.shipments where id = 'fd100000-0000-0000-0000-000000000004'),
  'a parcel returned to the store is flagged for staff');

select * from finish();
rollback;
