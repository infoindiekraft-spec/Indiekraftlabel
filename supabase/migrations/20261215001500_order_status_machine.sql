-- P4.8 Order status machine: the one way staff move an order along.
--
-- order_transition_allowed (P1) and its trigger reject any illegal move, whoever makes it.
-- On top of that, payment states belong to the payment functions alone:
--   pending_payment, payment_failed, confirmed     create_order / confirm_order_payment / record_payment_failure
--   refund_initiated, refunded                     mark_payment_refund / mark_payment_refunded (admin refunds: P5)
-- transition_order_status covers fulfilment, returns and cancellation, records who moved the
-- order and why, and puts stock back when an order is cancelled.

-- History rows carry an optional note, passed for the length of one transaction.
create or replace function public.log_order_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.order_status_history (order_id, from_status, to_status, changed_by, note)
    values (
      new.id,
      case when tg_op = 'UPDATE' then old.status end,
      new.status,
      (select auth.uid()),
      nullif(current_setting('indiekraft.status_note', true), '')
    );
  end if;
  return new;
end;
$$;

-- Raises P0001: forbidden, not_found, payment_managed, transition_not_allowed, reason_required.
-- Returns the order's status after the call (unchanged when already there).
create or replace function public.transition_order_status(
  p_order_id uuid,
  p_status public.order_status,
  p_note text default null
)
returns public.order_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  o record;
  it record;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not ((select auth.role()) = 'service_role' or public.is_staff()) then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  if p_status in ('pending_payment', 'payment_failed', 'confirmed', 'refund_initiated', 'refunded') then
    raise exception 'payment_managed' using errcode = 'P0001';
  end if;

  select id, status, stock_state into o from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if o.status = p_status then
    return o.status;
  end if;
  if not public.order_transition_allowed(o.status, p_status) then
    raise exception 'transition_not_allowed' using errcode = 'P0001';
  end if;
  if p_status = 'cancelled' and v_note is null then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  if v_note is not null and length(v_note) > 500 then
    v_note := left(v_note, 500);
  end if;

  perform set_config('indiekraft.status_note', coalesce(v_note, ''), true);

  if p_status = 'cancelled' then
    -- Unpaid order: hand the reservation back. Paid order: the units return to the shelf and
    -- the sale is uncounted. A paid order still needs its refund (P5 admin refunds).
    for it in
      select oi.variant_id, oi.product_id, sum(oi.quantity)::int as quantity
      from public.order_items oi
      where oi.order_id = o.id and oi.variant_id is not null
      group by oi.variant_id, oi.product_id
      order by oi.variant_id
    loop
      if o.stock_state = 'reserved' then
        update public.inventory set reserved = greatest(reserved - it.quantity, 0) where variant_id = it.variant_id;
      elsif o.stock_state = 'committed' then
        update public.inventory set on_hand = on_hand + it.quantity where variant_id = it.variant_id;
        if it.product_id is not null then
          update public.products set sales_count = greatest(sales_count - it.quantity, 0) where id = it.product_id;
        end if;
      end if;
    end loop;
    update public.orders
       set status = 'cancelled',
           stock_state = case when stock_state in ('reserved', 'committed') then 'released' else stock_state end,
           cancelled_at = now(),
           cancellation_reason = v_note
     where id = o.id;
  else
    update public.orders set status = p_status where id = o.id;
  end if;

  perform set_config('indiekraft.status_note', '', true);
  return p_status;
end;
$$;

revoke execute on function public.transition_order_status(uuid, public.order_status, text) from public, anon;
grant execute on function public.transition_order_status(uuid, public.order_status, text) to authenticated, service_role;
