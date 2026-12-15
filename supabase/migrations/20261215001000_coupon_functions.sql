-- P4.3 Coupons: one evaluation function shared by the cart and order creation.
-- With search_path = '', citext comparisons must name extensions.= or they fall back to text =.
--
-- A redemption counts against a coupon's limits unless its order failed or was cancelled,
-- so an unpaid order holds its use until it expires (P4.5 cancels expired orders) and a
-- failed payment gives it back. Order creation locks the coupon row (select ... for update)
-- before calling this, so two orders cannot both take the last use.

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
    and o.status not in ('payment_failed', 'cancelled');
$$;

-- error: null when the coupon applies; otherwise one of
--   'invalid'   unknown, inactive or not yet started (one answer, so codes cannot be probed)
--   'expired'   past expires_at
--   'exhausted' total usage limit reached
--   'used'      this customer's usage limit reached (by account or email)
--   'min_cart'  subtotal below min_cart_paise (returned so the cart can say how much more)
create or replace function public.evaluate_coupon(
  p_code text,
  p_subtotal_paise bigint,
  p_user_id uuid default null,
  p_email text default null
)
returns table (coupon_id uuid, code text, discount_paise bigint, error text, min_cart_paise bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c public.coupons%rowtype;
  uses record;
  amount bigint;
begin
  select * into c from public.coupons k where k.code operator(extensions.=) p_code::extensions.citext;
  if not found or not c.is_active or (c.starts_at is not null and c.starts_at > now()) then
    return query select null::uuid, null::text, 0::bigint, 'invalid'::text, null::bigint;
    return;
  end if;
  if c.expires_at is not null and c.expires_at <= now() then
    return query select c.id, c.code::text, 0::bigint, 'expired'::text, c.min_cart_paise;
    return;
  end if;
  select * into uses from public.coupon_uses(c.id, p_user_id, p_email);
  if c.usage_limit_total is not null and uses.total_uses >= c.usage_limit_total then
    return query select c.id, c.code::text, 0::bigint, 'exhausted'::text, c.min_cart_paise;
    return;
  end if;
  if c.usage_limit_per_customer is not null and (p_user_id is not null or p_email is not null)
     and uses.customer_uses >= c.usage_limit_per_customer then
    return query select c.id, c.code::text, 0::bigint, 'used'::text, c.min_cart_paise;
    return;
  end if;
  if p_subtotal_paise < c.min_cart_paise or p_subtotal_paise <= 0 then
    return query select c.id, c.code::text, 0::bigint, 'min_cart'::text, c.min_cart_paise;
    return;
  end if;

  if c.discount_type = 'percent' then
    -- Rounded down to the paisa, so the discount never exceeds the advertised percentage.
    amount := (p_subtotal_paise * c.value) / 10000;
    if c.max_discount_paise is not null then
      amount := least(amount, c.max_discount_paise);
    end if;
  else
    amount := c.value;
  end if;
  amount := least(amount, p_subtotal_paise);
  return query select c.id, c.code::text, amount, null::text, c.min_cart_paise;
end;
$$;

revoke all on function public.coupon_uses(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.evaluate_coupon(text, bigint, uuid, text) from public, anon, authenticated;
grant execute on function public.coupon_uses(uuid, uuid, text) to service_role;
grant execute on function public.evaluate_coupon(text, bigint, uuid, text) to service_role;
