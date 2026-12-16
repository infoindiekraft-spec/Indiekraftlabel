-- P8.1 Database lint: three functions assigned plain text to enum variables (an implicit cast
-- that works but is not checked). Same bodies with explicit casts; grants are unchanged.

CREATE OR REPLACE FUNCTION public.mark_payment_refunded(p_refund_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  rf record;
  pay record;
  v_done bigint;
  v_pending boolean;
  v_status public.payment_status;
begin
  select * into rf from public.refunds where provider_refund_id = p_refund_id for update;
  if found then
    if rf.status = 'processed' then
      return;
    end if;
    update public.refunds set status = 'processed', processed_at = now() where id = rf.id;
    update public.returns set status = 'refunded' where refund_id = rf.id and status = 'received';
    select * into pay from public.payments where id = rf.payment_id for update;
    select coalesce(sum(amount_paise) filter (where status = 'processed'), 0), bool_or(status = 'pending')
      into v_done, v_pending
      from public.refunds where payment_id = pay.id;
    v_status := (case when coalesce(v_pending, false) then 'refund_pending'
                     when v_done >= pay.amount_paise then 'refunded'
                     else 'partially_refunded' end)::public.payment_status;
    update public.payments set status = v_status, refunded_at = now() where id = pay.id;
    update public.orders set payment_status = v_status where id = rf.order_id;
    if not coalesce(v_pending, false) then
      perform set_config('indiekraft.status_note', 'Refund completed by the payment provider', true);
      update public.orders set status = 'refunded' where id = rf.order_id and status = 'refund_initiated';
      perform set_config('indiekraft.status_note', '', true);
    end if;
    return;
  end if;

  select * into pay from public.payments where refund_id = p_refund_id for update;
  if not found or pay.status = 'refunded' then
    return;
  end if;
  update public.payments set status = 'refunded', refunded_at = now() where id = pay.id;
  update public.orders set status = 'refunded', payment_status = 'refunded'
   where id = pay.order_id and status = 'refund_initiated';
end;
$function$;

CREATE OR REPLACE FUNCTION public.settle_order_returns(p_order_id uuid, p_note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_status public.order_status;
  v_open boolean;
  v_back boolean;
  v_target public.order_status;
begin
  select status into v_status from public.orders where id = p_order_id for update;
  if v_status not in ('delivered', 'return_requested') then
    return;
  end if;
  select exists (select 1 from public.returns where order_id = p_order_id and status in ('requested', 'approved')),
         exists (select 1 from public.returns where order_id = p_order_id and status in ('received', 'refunded'))
    into v_open, v_back;
  v_target := (case when v_open then 'return_requested'
                   when v_back then 'returned'
                   else 'delivered' end)::public.order_status;
  if v_target <> v_status then
    perform set_config('indiekraft.status_note', coalesce(p_note, ''), true);
    update public.orders set status = v_target where id = p_order_id;
    perform set_config('indiekraft.status_note', '', true);
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.apply_shipment_tracking(p_shipment_id uuid, p_status shipment_status DEFAULT NULL::shipment_status, p_courier text DEFAULT NULL::text, p_estimated_delivery date DEFAULT NULL::date, p_delivered_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_tracking_url text DEFAULT NULL::text, p_events jsonb DEFAULT '[]'::jsonb)
 RETURNS shipment_status
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  v_target := (case
    when v_status = 'delivered' then 'delivered'
    when v_status = 'out_for_delivery' then 'out_for_delivery'
    when v_status in ('picked_up', 'in_transit', 'failed_delivery') then 'shipped'
  end)::public.order_status;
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
$function$;
