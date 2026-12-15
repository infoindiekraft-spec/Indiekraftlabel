-- P4.6 Payments: order access for guests, payment confirmation and failure.

-- SHA-256 of a random token kept in an httpOnly cookie, so a guest can pay for and view
-- their own order without an account. Rotated each time checkout hands out a new token.
alter table public.orders
  add column access_token_hash text check (access_token_hash is null or access_token_hash ~ '^[0-9a-f]{64}$');

-- Marks a verified payment captured and confirms its order. Idempotent: the browser callback
-- and the webhook (P4.7) may both call it, in either order. Returns
--   'confirmed'          this call confirmed the order and committed its stock
--   'already_confirmed'  an earlier call did
--   'late_payment'       the order had already been cancelled (reservation expired): the
--                        payment is recorded as captured and must be refunded
-- Raises P0001 'unknown_payment' or 'amount_mismatch'.
create or replace function public.confirm_order_payment(
  p_provider_order_id text,
  p_provider_payment_id text,
  p_amount_paise bigint,
  p_method text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  pay record;
  o record;
  it record;
begin
  select * into pay from public.payments where provider_order_id = p_provider_order_id for update;
  if not found then
    raise exception 'unknown_payment' using errcode = 'P0001';
  end if;
  select * into o from public.orders where id = pay.order_id for update;
  if p_amount_paise <> pay.amount_paise or pay.amount_paise <> o.total_paise then
    raise exception 'amount_mismatch' using errcode = 'P0001';
  end if;

  if pay.status = 'captured' and o.stock_state = 'committed' then
    return 'already_confirmed';
  end if;

  update public.payments
     set status = 'captured',
         -- A failed attempt may have come first on the same provider order: keep the one that paid.
         provider_payment_id = case when pay.status = 'captured' then pay.provider_payment_id else p_provider_payment_id end,
         method = coalesce(p_method, method),
         verified_at = coalesce(verified_at, now()),
         error_code = null,
         error_description = null
   where id = pay.id;

  if o.status = 'cancelled' or o.stock_state = 'released' then
    update public.orders set payment_status = 'captured' where id = o.id;
    return 'late_payment';
  end if;

  if o.stock_state = 'committed' then
    return 'already_confirmed';
  end if;

  -- Reserved stock becomes a sale: off the shelf and out of the reservation.
  for it in
    select oi.variant_id, oi.product_id, sum(oi.quantity)::int as quantity
    from public.order_items oi
    where oi.order_id = o.id and oi.variant_id is not null
    group by oi.variant_id, oi.product_id
    order by oi.variant_id
  loop
    update public.inventory
       set on_hand = on_hand - it.quantity,
           reserved = reserved - it.quantity
     where variant_id = it.variant_id;
    update public.products set sales_count = sales_count + it.quantity where id = it.product_id;
  end loop;

  update public.orders
     set status = 'confirmed', payment_status = 'captured', stock_state = 'committed'
   where id = o.id;
  return 'confirmed';
end;
$$;

-- Records a failed payment attempt. The order keeps its reservation (and coupon use) so the
-- customer can retry until it expires. Never moves an order that is already confirmed.
create or replace function public.record_payment_failure(
  p_provider_order_id text,
  p_provider_payment_id text,
  p_error_code text,
  p_error_description text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  pay record;
begin
  select * into pay from public.payments where provider_order_id = p_provider_order_id for update;
  if not found or pay.status = 'captured' then
    return;
  end if;
  update public.payments
     set status = 'failed',
         provider_payment_id = coalesce(p_provider_payment_id, provider_payment_id),
         error_code = left(p_error_code, 100),
         error_description = left(p_error_description, 500)
   where id = pay.id;
  update public.orders
     set status = 'payment_failed', payment_status = 'failed'
   where id = pay.order_id and status = 'pending_payment';
end;
$$;

revoke all on function public.confirm_order_payment(text, text, bigint, text) from public, anon, authenticated;
revoke all on function public.record_payment_failure(text, text, text, text) from public, anon, authenticated;
grant execute on function public.confirm_order_payment(text, text, bigint, text) to service_role;
grant execute on function public.record_payment_failure(text, text, text, text) to service_role;
