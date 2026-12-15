-- P5.2 Admin dashboard figures in one round trip. Staff only.
--
-- Definitions (also in DATABASE.md):
--   sale          an order whose payment was captured and that has not been cancelled,
--                 returned or refunded
--   revenue       sum of sale totals (GST included when prices include it), by the day the
--                 order was placed, in India time (Asia/Kolkata)
--   to fulfil     paid orders not yet shipped (confirmed, processing, packed), any date
--   in transit    shipped or out for delivery, any date
--   awaiting pay  unpaid orders still holding stock
--   customers     accounts without a staff or admin role
--   low stock     variants of active products whose on hand minus reserved is at or below
--                 their low-stock threshold

create or replace function public.admin_dashboard(p_days int default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_days int;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_from date;
  v_prev_from date;
  v_result jsonb;
begin
  if not public.is_staff() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  v_days := case when p_days in (7, 30, 90) then p_days else 30 end;
  v_from := v_today - (v_days - 1);
  v_prev_from := v_from - v_days;

  with sales as (
    select o.id, o.total_paise, (o.created_at at time zone 'Asia/Kolkata')::date as day,
           exists (select 1 from public.payments p where p.order_id = o.id and p.provider = 'mock' and p.status = 'captured') as is_mock
    from public.orders o
    where o.payment_status = 'captured'
      and o.status not in ('cancelled', 'returned', 'refund_initiated', 'refunded')
      and o.created_at >= ((v_prev_from)::timestamp at time zone 'Asia/Kolkata')
  ),
  current_sales as (select * from sales where day >= v_from),
  days as (select generate_series(v_from, v_today, interval '1 day')::date as day)
  select jsonb_build_object(
    'days', v_days,
    'from', v_from,
    'to', v_today,
    'revenue_paise', coalesce((select sum(total_paise) from current_sales), 0),
    'previous_revenue_paise', coalesce((select sum(total_paise) from sales where day < v_from), 0),
    'orders', (select count(*) from current_sales),
    'previous_orders', (select count(*) from sales where day < v_from),
    'mock_orders', (select count(*) from current_sales where is_mock),
    'to_fulfil', (select count(*) from public.orders where status in ('confirmed', 'processing', 'packed')),
    'in_transit', (select count(*) from public.orders where status in ('shipped', 'out_for_delivery')),
    'awaiting_payment', (select count(*) from public.orders where status in ('pending_payment', 'payment_failed') and stock_state = 'reserved'),
    'delivered', (select count(distinct o.id) from public.orders o join public.order_status_history h on h.order_id = o.id
                  where h.to_status = 'delivered' and (h.created_at at time zone 'Asia/Kolkata')::date >= v_from),
    'customers', (select count(*) from public.profiles pr where not exists (select 1 from public.user_roles r where r.user_id = pr.id)),
    'new_customers', (select count(*) from public.profiles pr
                      where (pr.created_at at time zone 'Asia/Kolkata')::date >= v_from
                        and not exists (select 1 from public.user_roles r where r.user_id = pr.id)),
    'daily', (select jsonb_agg(jsonb_build_object(
                'day', d.day,
                'revenue_paise', coalesce((select sum(s.total_paise) from current_sales s where s.day = d.day), 0),
                'orders', (select count(*) from current_sales s where s.day = d.day)
              ) order by d.day) from days d),
    'best_sellers', coalesce((select jsonb_agg(b order by b.units desc, b.revenue_paise desc) from (
                select oi.product_id, max(oi.product_name) as name, max(oi.product_slug) as slug,
                       sum(oi.quantity)::int as units, sum(oi.line_total_paise - oi.discount_paise)::bigint as revenue_paise
                from public.order_items oi join current_sales s on s.id = oi.order_id
                group by oi.product_id
                order by units desc, revenue_paise desc
                limit 5) b), '[]'::jsonb),
    'low_stock', coalesce((select jsonb_agg(l order by l.available, l.name) from (
                select v.id as variant_id, p.id as product_id, p.name, v.sku, v.size, v.colour,
                       (i.on_hand - i.reserved) as available, i.low_stock_threshold as threshold
                from public.inventory i
                join public.product_variants v on v.id = i.variant_id
                join public.products p on p.id = v.product_id
                where p.status = 'active' and v.is_active and (i.on_hand - i.reserved) <= i.low_stock_threshold
                order by available, p.name
                limit 10) l), '[]'::jsonb),
    'low_stock_total', (select count(*) from public.inventory i
                join public.product_variants v on v.id = i.variant_id
                join public.products p on p.id = v.product_id
                where p.status = 'active' and v.is_active and (i.on_hand - i.reserved) <= i.low_stock_threshold),
    'recent_orders', coalesce((select jsonb_agg(r order by r.created_at desc) from (
                select o.id, o.order_number, o.email, o.total_paise, o.status, o.payment_status, o.created_at
                from public.orders o order by o.created_at desc limit 8) r), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

revoke execute on function public.admin_dashboard(int) from public, anon;
grant execute on function public.admin_dashboard(int) to authenticated;
