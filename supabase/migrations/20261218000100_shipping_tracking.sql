-- P7.3 Courier shipments (Shiprocket or the TEST/MOCK adapter), tracking and status updates.
--
--   1. An order has at most one live courier shipment (manual tracking rows are separate).
--   2. apply_shipment_tracking: the one way tracking reaches the database (webhook, scheduled
--      sync, staff refresh). It never moves a shipment backwards or out of a final state, keeps
--      courier scans once, and moves the order along: picked up or in transit → shipped, out for
--      delivery → out for delivery, delivered → delivered, stepping through the order statuses
--      the state machine allows, with a history note. It never cancels or returns an order:
--      cancelled shipments, failed deliveries and returns to origin are left for staff.

alter table public.shipments
  add column last_synced_at timestamptz,
  add column pickup_date date,
  add column attention text check (attention is null or char_length(attention) <= 300);

comment on column public.shipments.attention is 'Why the shipment needs staff (last provider failure, failed delivery, return to origin). Null when fine.';

create unique index shipments_one_live_courier_per_order
  on public.shipments (order_id)
  where provider <> 'manual' and status <> 'cancelled';

create index shipments_active_sync_idx on public.shipments (last_synced_at nulls first)
  where provider <> 'manual' and awb is not null
    and status not in ('delivered', 'rto_delivered', 'cancelled');

alter table public.shipment_events
  add constraint shipment_events_sizes check (
    char_length(status) <= 40 and (description is null or char_length(description) <= 300)
    and (location is null or char_length(location) <= 120)
  );

-- Order of the journey. Equal ranks may follow each other (a failed attempt, then out for
-- delivery again).
create or replace function public.shipment_status_rank(s public.shipment_status)
returns int
language sql
immutable
set search_path = ''
as $$
  select case s
    when 'pending' then 0
    when 'created' then 1
    when 'pickup_scheduled' then 2
    when 'picked_up' then 3
    when 'in_transit' then 4
    when 'out_for_delivery' then 4
    when 'failed_delivery' then 4
    when 'delivered' then 6
    when 'rto_initiated' then 7
    when 'rto_delivered' then 8
    when 'cancelled' then 9
  end;
$$;

-- p_events: [{"at": timestamptz, "status": text, "activity": text, "location": text|null}]
-- Returns the shipment's status after the call.
create or replace function public.apply_shipment_tracking(
  p_shipment_id uuid,
  p_status public.shipment_status default null,
  p_courier text default null,
  p_estimated_delivery date default null,
  p_delivered_at timestamptz default null,
  p_tracking_url text default null,
  p_events jsonb default '[]'::jsonb
)
returns public.shipment_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  sh record;
  o record;
  v_status public.shipment_status;
  v_target public.order_status;
  v_step public.order_status;
  ev jsonb;
begin
  select * into sh from public.shipments where id = p_shipment_id and provider <> 'manual' for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;

  v_status := sh.status;
  if p_status is not null
     and sh.status not in ('delivered', 'rto_delivered', 'cancelled')
     and public.shipment_status_rank(p_status) >= public.shipment_status_rank(sh.status) then
    v_status := p_status;
  end if;

  update public.shipments set
    status = v_status,
    courier = coalesce(nullif(btrim(left(p_courier, 80)), ''), courier),
    estimated_delivery = case when v_status in ('delivered', 'rto_delivered', 'cancelled') then estimated_delivery
                              else coalesce(p_estimated_delivery, estimated_delivery) end,
    tracking_url = case when p_tracking_url ~ '^https://[^\s]+$' then left(p_tracking_url, 500) else tracking_url end,
    shipped_at = case when public.shipment_status_rank(v_status) >= 3 and v_status <> 'cancelled'
                      then coalesce(shipped_at, now()) else shipped_at end,
    delivered_at = case when v_status = 'delivered' then coalesce(delivered_at, p_delivered_at, now()) else delivered_at end,
    attention = case v_status
                  when 'failed_delivery' then 'Delivery attempt failed. Check with the courier.'
                  when 'rto_initiated' then 'Returning to the store (RTO).'
                  when 'rto_delivered' then 'Returned to the store (RTO). Decide refund or reship.'
                  when 'cancelled' then attention
                  else null
                end,
    last_synced_at = now()
  where id = sh.id;

  for ev in select * from jsonb_array_elements(coalesce(p_events, '[]'::jsonb)) loop
    begin
      insert into public.shipment_events (shipment_id, status, description, location, occurred_at)
      values (
        sh.id,
        left(coalesce(nullif(ev->>'status', ''), 'update'), 40),
        nullif(left(btrim(coalesce(ev->>'activity', '')), 300), ''),
        nullif(left(btrim(coalesce(ev->>'location', '')), 120), ''),
        (ev->>'at')::timestamptz
      )
      on conflict (shipment_id, occurred_at, status) do nothing;
    exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow or not_null_violation then
      -- A scan without a usable time is skipped; the status above still applies.
      null;
    end;
  end loop;

  -- Move the order along with the parcel.
  v_target := case
    when v_status = 'delivered' then 'delivered'
    when v_status = 'out_for_delivery' then 'out_for_delivery'
    when v_status in ('picked_up', 'in_transit', 'failed_delivery') then 'shipped'
  end;
  if v_target is not null then
    select id, status into o from public.orders where id = sh.order_id for update;
    perform set_config('indiekraft.status_note', 'Courier update', true);
    for v_step in
      select s from unnest(array['processing', 'packed', 'shipped', 'out_for_delivery', 'delivered']::public.order_status[]) with ordinality as t(s, n)
      where n <= array_position(array['processing', 'packed', 'shipped', 'out_for_delivery', 'delivered']::public.order_status[], v_target)
      order by n
    loop
      if o.status = v_step then
        continue;
      end if;
      -- Skip out for delivery when the courier reports delivery straight from transit.
      if v_step = 'out_for_delivery' and v_target = 'delivered' and o.status = 'shipped' then
        continue;
      end if;
      if public.order_transition_allowed(o.status, v_step) then
        update public.orders set status = v_step where id = o.id;
        o.status := v_step;
      end if;
    end loop;
    perform set_config('indiekraft.status_note', '', true);
  end if;

  return v_status;
end;
$$;
revoke execute on function public.apply_shipment_tracking(uuid, public.shipment_status, text, date, timestamptz, text, jsonb) from public, anon, authenticated;
grant execute on function public.apply_shipment_tracking(uuid, public.shipment_status, text, date, timestamptz, text, jsonb) to service_role;
revoke execute on function public.shipment_status_rank(public.shipment_status) from public, anon;
