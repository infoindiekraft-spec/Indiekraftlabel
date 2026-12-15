-- P4.5 Checkout: order creation with stock reservation, and reservation release.
--
-- Stock life cycle per order (orders.stock_state):
--   reserved  -> inventory.reserved holds the quantities (order created, awaiting payment)
--   committed -> payment confirmed: quantities taken off on_hand and reserved (P4.7)
--   released  -> order cancelled or expired: reserved quantities given back
-- Inventory rows are always locked in variant id order so concurrent checkouts cannot deadlock.

alter table public.orders
  add column checkout_token uuid unique,
  add column stock_state text not null default 'reserved'
    check (stock_state in ('reserved', 'committed', 'released'));

-- A coupon use is held until the order is cancelled (an unpaid order is cancelled when its
-- reservation expires), so a failed payment that is retried keeps its use.
create or replace function public.coupon_uses(p_coupon_id uuid, p_user_id uuid default null, p_email text default null)
returns table (total_uses bigint, customer_uses bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select
    count(*),
    count(*) filter (
      where (p_user_id is not null and r.user_id = p_user_id)
         or (p_email is not null and r.email operator(extensions.=) p_email::extensions.citext)
    )
  from public.coupon_redemptions r
  join public.orders o on o.id = r.order_id
  where r.coupon_id = p_coupon_id
    and o.status <> 'cancelled';
$$;

-- Gives back an order's reserved stock and cancels it. No-op unless stock is still reserved.
create or replace function public.release_order_reservation(p_order_id uuid, p_reason text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  o record;
  it record;
begin
  select id, status, stock_state into o from public.orders where id = p_order_id for update;
  if not found or o.stock_state <> 'reserved' or o.status not in ('pending_payment', 'payment_failed') then
    return false;
  end if;
  for it in
    select oi.variant_id, sum(oi.quantity)::int as quantity
    from public.order_items oi
    where oi.order_id = p_order_id and oi.variant_id is not null
    group by oi.variant_id
    order by oi.variant_id
  loop
    update public.inventory
       set reserved = greatest(reserved - it.quantity, 0)
     where variant_id = it.variant_id;
  end loop;
  update public.orders
     set stock_state = 'released', status = 'cancelled', cancelled_at = now(), cancellation_reason = p_reason
   where id = p_order_id;
  return true;
end;
$$;

-- Cancels unpaid orders whose reservation has expired. Called before each order is created;
-- also safe to run on a schedule.
create or replace function public.release_expired_reservations(p_limit int default 100)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  o record;
  n int := 0;
begin
  for o in
    select id from public.orders
    where status in ('pending_payment', 'payment_failed')
      and stock_state = 'reserved'
      and reservation_expires_at < now()
    order by reservation_expires_at
    limit p_limit
    for update skip locked
  loop
    if public.release_order_reservation(o.id, 'Payment not completed in time') then
      n := n + 1;
    end if;
  end loop;
  return n;
end;
$$;

-- Creates a pending_payment order from server-computed amounts after re-checking, under
-- row locks, everything the amounts depend on: each variant's price, active state and free
-- stock, and the coupon (locked so its last use cannot be taken twice). Reserves the stock.
-- Errors are raised with errcode P0001 and a short code as the message:
--   empty_cart, unavailable, price_changed, insufficient_stock (detail = variant id),
--   coupon_<error> (see evaluate_coupon), totals_changed.
-- Calling again with the same checkout token returns the first order (created = false).
create or replace function public.create_order(
  p_checkout_token uuid,
  p_user_id uuid,
  p_email text,
  p_phone text,
  p_shipping_address jsonb,
  p_items jsonb,
  p_subtotal_paise bigint,
  p_discount_paise bigint,
  p_shipping_paise bigint,
  p_tax_paise bigint,
  p_total_paise bigint,
  p_tax_inclusive boolean,
  p_gst_rate_bp int,
  p_coupon_code text default null,
  p_reservation_minutes int default 30
)
returns table (order_id uuid, order_number text, created boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing record;
  it record;
  v record;
  ev record;
  v_coupon_id uuid;
  v_coupon_code text;
  v_order_id uuid;
  v_order_number text;
  v_subtotal bigint := 0;
  v_discount bigint := 0;
begin
  select o.id, o.order_number into existing from public.orders o where o.checkout_token = p_checkout_token;
  if found then
    return query select existing.id, existing.order_number, false;
    return;
  end if;

  perform public.release_expired_reservations();

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'empty_cart' using errcode = 'P0001';
  end if;

  begin
    if p_coupon_code is not null then
      select k.id into v_coupon_id from public.coupons k
       where k.code operator(extensions.=) p_coupon_code::extensions.citext
       for update;
      select * into ev from public.evaluate_coupon(p_coupon_code, p_subtotal_paise, p_user_id, p_email);
      if ev.error is not null then
        raise exception 'coupon_%', ev.error using errcode = 'P0001';
      end if;
      if ev.discount_paise <> p_discount_paise then
        raise exception 'totals_changed' using errcode = 'P0001';
      end if;
      v_coupon_code := ev.code;
    elsif p_discount_paise <> 0 then
      raise exception 'totals_changed' using errcode = 'P0001';
    end if;

    for it in
      select (e ->> 'variant_id')::uuid as variant_id,
             (e ->> 'quantity')::int as quantity,
             (e ->> 'unit_price_paise')::bigint as unit_price,
             coalesce((e ->> 'discount_paise')::bigint, 0) as discount,
             coalesce((e ->> 'tax_paise')::bigint, 0) as tax,
             coalesce((e ->> 'gst_rate_bp')::int, 0) as rate
      from jsonb_array_elements(p_items) e
      order by 1
    loop
      select coalesce(pv.price_override_paise, p.price_paise) as price,
             i.on_hand, i.reserved
        into v
        from public.inventory i
        join public.product_variants pv on pv.id = i.variant_id
        join public.products p on p.id = pv.product_id
       where i.variant_id = it.variant_id and pv.is_active and p.status = 'active'
       for update of i;
      if not found or v.price is null then
        raise exception 'unavailable' using errcode = 'P0001', detail = it.variant_id::text;
      end if;
      if v.price <> it.unit_price then
        raise exception 'price_changed' using errcode = 'P0001', detail = it.variant_id::text;
      end if;
      if it.quantity < 1 or v.on_hand - v.reserved < it.quantity then
        raise exception 'insufficient_stock' using errcode = 'P0001', detail = it.variant_id::text;
      end if;
      update public.inventory set reserved = reserved + it.quantity where variant_id = it.variant_id;
      v_subtotal := v_subtotal + it.unit_price * it.quantity;
      v_discount := v_discount + it.discount;
    end loop;

    if v_subtotal <> p_subtotal_paise or v_discount <> p_discount_paise then
      raise exception 'totals_changed' using errcode = 'P0001';
    end if;

    insert into public.orders (
      checkout_token, user_id, email, phone, shipping_address,
      subtotal_paise, discount_paise, shipping_paise, tax_paise, total_paise,
      tax_inclusive, gst_rate_bp, coupon_id, coupon_code, reservation_expires_at
    ) values (
      p_checkout_token, p_user_id, p_email, p_phone, p_shipping_address,
      p_subtotal_paise, p_discount_paise, p_shipping_paise, p_tax_paise, p_total_paise,
      p_tax_inclusive, p_gst_rate_bp, v_coupon_id, v_coupon_code,
      now() + make_interval(mins => p_reservation_minutes)
    )
    returning id, orders.order_number into v_order_id, v_order_number;

    insert into public.order_items (
      order_id, variant_id, product_id, product_name, product_slug, sku, size, colour, image_path,
      unit_price_paise, quantity, line_total_paise, discount_paise, tax_paise, gst_rate_bp
    )
    select v_order_id, pv.id, p.id, p.name, p.slug, pv.sku, pv.size, pv.colour, img.storage_path,
           (e ->> 'unit_price_paise')::bigint, (e ->> 'quantity')::int,
           (e ->> 'unit_price_paise')::bigint * (e ->> 'quantity')::int,
           coalesce((e ->> 'discount_paise')::bigint, 0), coalesce((e ->> 'tax_paise')::bigint, 0),
           coalesce((e ->> 'gst_rate_bp')::int, 0)
      from jsonb_array_elements(p_items) with ordinality as x(e, n)
      join public.product_variants pv on pv.id = (e ->> 'variant_id')::uuid
      join public.products p on p.id = pv.product_id
      left join lateral (
        select pi.storage_path from public.product_images pi
        where pi.product_id = p.id and pi.kind = 'image'
        order by (pi.colour = pv.colour) desc nulls last, pi.is_primary desc, pi.sort_order
        limit 1
      ) img on true
     order by x.n;

    if v_coupon_id is not null then
      insert into public.coupon_redemptions (coupon_id, order_id, user_id, email, discount_paise)
      values (v_coupon_id, v_order_id, p_user_id, p_email, p_discount_paise);
    end if;
  exception
    when unique_violation then
      -- The same checkout was submitted twice at once: everything above is rolled back and
      -- the order the other call created is returned.
      select o.id, o.order_number into existing from public.orders o where o.checkout_token = p_checkout_token;
      if found then
        return query select existing.id, existing.order_number, false;
        return;
      end if;
      raise;
  end;

  return query select v_order_id, v_order_number, true;
end;
$$;

revoke all on function public.release_order_reservation(uuid, text) from public, anon, authenticated;
revoke all on function public.release_expired_reservations(int) from public, anon, authenticated;
revoke all on function public.create_order(uuid, uuid, text, text, jsonb, jsonb, bigint, bigint, bigint, bigint, bigint, boolean, int, text, int) from public, anon, authenticated;
grant execute on function public.release_order_reservation(uuid, text) to service_role;
grant execute on function public.release_expired_reservations(int) to service_role;
grant execute on function public.create_order(uuid, uuid, text, text, jsonb, jsonb, bigint, bigint, bigint, bigint, bigint, boolean, int, text, int) to service_role;
