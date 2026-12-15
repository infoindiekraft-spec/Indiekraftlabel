-- P5.6 Orders, customers, returns, cancellations and refunds in the admin.
--
--   1. refunds: one row per refund (full or partial) with the provider's refund id. Refunds are
--      started by an admin (through the payment provider, or recorded when made in the
--      provider's dashboard) and completed by the provider's webhook.
--   2. Returns: request_return (customer for their own delivered order within the store's
--      return window, or staff for any delivered order) and admin_decide_return (approve,
--      reject, receive with optional restock, cancel). The order moves between delivered,
--      return_requested and returned to match its open returns.
--   3. Manual shipments (courier, AWB, tracking link) follow the order's status.
--   4. admin_customers: accounts with their orders and spend, for staff.
--   5. store_settings.return_window_days: null until the owner sets the policy; customers
--      cannot request returns online until then (staff can still open one for them).

alter table public.store_settings
  add column return_window_days int check (return_window_days is null or return_window_days between 1 and 365);

alter table public.shipments
  add constraint shipments_tracking_url_https check (tracking_url is null or tracking_url ~ '^https://[^\s]+$');

-- Refunds -------------------------------------------------------------------
create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  payment_id uuid not null references public.payments (id) on delete restrict,
  provider text not null,
  provider_refund_id text not null unique,
  amount_paise bigint not null check (amount_paise > 0),
  reason text not null check (char_length(reason) between 3 and 500),
  status text not null default 'pending' check (status in ('pending', 'processed')),
  -- True for refunds through the development mock provider (never real money).
  is_mock boolean not null default false,
  -- True when the refund was made in the provider's dashboard and only recorded here.
  recorded_only boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);
alter table public.refunds enable row level security;
create index refunds_order_idx on public.refunds (order_id);

create policy "refunds: owner read" on public.refunds
  for select to authenticated using (
    exists (select 1 from public.orders o where o.id = order_id and o.user_id = (select auth.uid())));
create policy "refunds: staff read" on public.refunds
  for select to authenticated using ((select public.is_staff()));

alter table public.returns
  add column refund_id uuid references public.refunds (id) on delete set null,
  add column received_at timestamptz,
  add column restocked boolean not null default false,
  add column created_by uuid references auth.users (id) on delete set null;

-- When the order was delivered (latest move to delivered), or null.
create or replace function public.order_delivered_at(p_order_id uuid)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select max(created_at) from public.order_status_history
   where order_id = p_order_id and to_status = 'delivered';
$$;
revoke execute on function public.order_delivered_at(uuid) from public, anon;
grant execute on function public.order_delivered_at(uuid) to authenticated;

-- Moves the order to match its returns: return_requested while any return is open
-- (requested or approved); then returned when something came back, or delivered when nothing
-- did. Only touches orders in delivered / return_requested.
create or replace function public.settle_order_returns(p_order_id uuid, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
  v_target := case when v_open then 'return_requested'
                   when v_back then 'returned'
                   else 'delivered' end;
  if v_target <> v_status then
    perform set_config('indiekraft.status_note', coalesce(p_note, ''), true);
    update public.orders set status = v_target where id = p_order_id;
    perform set_config('indiekraft.status_note', '', true);
  end if;
end;
$$;
revoke execute on function public.settle_order_returns(uuid, text) from public, anon, authenticated;

-- Opens returns on a delivered order. p_items: [{"order_item_id": uuid, "quantity": int}, ...].
-- Customers: their own order, only while the store's return window is open. Staff: any
-- delivered order (for requests made by phone, email or chat).
-- Raises P0001: forbidden, not_found, not_returnable, returns_closed, window_closed,
-- bad_items, already_open, reason_required.
create or replace function public.request_return(p_order_id uuid, p_items jsonb, p_reason text)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  o record;
  it record;
  v_staff boolean := public.is_staff();
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_window int;
  v_delivered timestamptz;
  v_count int := 0;
  v_left int;
  v_unit numeric;
begin
  if (select auth.uid()) is null then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  select id, user_id, status, tax_inclusive into o from public.orders where id = p_order_id for update;
  if not found or (not v_staff and o.user_id is distinct from (select auth.uid())) then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  -- Once an order is marked returned (and then refunded) it stays closed to further returns.
  if o.status not in ('delivered', 'return_requested') then
    raise exception 'not_returnable' using errcode = 'P0001';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  if not v_staff then
    select return_window_days into v_window from public.store_settings;
    if v_window is null then
      raise exception 'returns_closed' using errcode = 'P0001';
    end if;
    v_delivered := public.order_delivered_at(o.id);
    if v_delivered is null or v_delivered + make_interval(days => v_window) < now() then
      raise exception 'window_closed' using errcode = 'P0001';
    end if;
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 50 then
    raise exception 'bad_items' using errcode = 'P0001';
  end if;

  for it in
    select (x ->> 'order_item_id')::uuid as item_id, (x ->> 'quantity')::int as quantity
      from jsonb_array_elements(p_items) x
  loop
    select oi.quantity - coalesce((select sum(r.quantity) from public.returns r
                                    where r.order_item_id = oi.id and r.status not in ('rejected', 'cancelled')), 0),
           (oi.line_total_paise - oi.discount_paise + case when o.tax_inclusive then 0 else oi.tax_paise end)::numeric / oi.quantity
      into v_left, v_unit
      from public.order_items oi where oi.id = it.item_id and oi.order_id = o.id;
    if not found or it.quantity is null or it.quantity < 1 or it.quantity > v_left then
      raise exception 'bad_items' using errcode = 'P0001';
    end if;
    if exists (select 1 from public.returns where order_item_id = it.item_id and status in ('requested', 'approved', 'received')) then
      raise exception 'already_open' using errcode = 'P0001';
    end if;
    insert into public.returns (order_id, order_item_id, user_id, quantity, reason, refund_amount_paise, created_by)
    values (o.id, it.item_id, o.user_id, it.quantity, left(v_reason, 1000), floor(v_unit * it.quantity)::bigint, (select auth.uid()));
    v_count := v_count + 1;
  end loop;

  perform public.settle_order_returns(o.id, case when v_staff then 'Return opened by staff' else 'Return requested by the customer' end);
  if v_staff then
    perform public.log_admin_action('return.open', 'order', o.id::text, jsonb_build_object('items', p_items, 'reason', left(v_reason, 200)));
  end if;
  return v_count;
end;
$$;
revoke execute on function public.request_return(uuid, jsonb, text) from public, anon;
grant execute on function public.request_return(uuid, jsonb, text) to authenticated;

-- Staff decide on a return: approved, rejected, received (optionally back into stock) or
-- cancelled. Raises P0001: forbidden, not_found, transition_not_allowed.
create or replace function public.admin_decide_return(p_return_id uuid, p_status public.return_status, p_note text default null, p_restock boolean default true)
returns public.return_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_item record;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not public.is_staff() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  select * into r from public.returns where id = p_return_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if not ((r.status = 'requested' and p_status in ('approved', 'rejected', 'cancelled'))
       or (r.status = 'approved' and p_status in ('received', 'cancelled'))) then
    raise exception 'transition_not_allowed' using errcode = 'P0001';
  end if;

  if p_status = 'received' and p_restock then
    select variant_id, product_id into v_item from public.order_items where id = r.order_item_id;
    if v_item.variant_id is not null then
      update public.inventory set on_hand = on_hand + r.quantity where variant_id = v_item.variant_id;
    end if;
    if v_item.product_id is not null then
      update public.products set sales_count = greatest(sales_count - r.quantity, 0) where id = v_item.product_id;
    end if;
  end if;

  update public.returns
     set status = p_status,
         notes = case when v_note is null then notes else concat_ws(E'\n', notes, left(v_note, 500)) end,
         received_at = case when p_status = 'received' then now() else received_at end,
         restocked = restocked or (p_status = 'received' and p_restock)
   where id = r.id;

  perform public.log_admin_action('return.' || p_status::text, 'return', r.id::text,
    jsonb_build_object('order_id', r.order_id, 'from', r.status, 'note', v_note, 'restocked', p_status = 'received' and p_restock));
  perform public.settle_order_returns(r.order_id, v_note);
  return p_status;
end;
$$;
revoke execute on function public.admin_decide_return(uuid, public.return_status, text, boolean) from public, anon;
grant execute on function public.admin_decide_return(uuid, public.return_status, text, boolean) to authenticated;

-- What can still be refunded on an order: the captured payment less refunds already started.
-- Raises P0001: forbidden (not an admin), not_found, not_refundable (nothing paid, or the order
-- is not cancelled, returned or already refunding).
create or replace function public.admin_refund_check(p_order_id uuid)
returns table (payment_id uuid, provider text, provider_payment_id text, paid_paise bigint, refundable_paise bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  o record;
  p record;
  v_refunded bigint;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  select id, status into o from public.orders where id = p_order_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  select * into p from public.payments
   where order_id = o.id and status in ('captured', 'refund_pending', 'partially_refunded', 'refunded')
   order by created_at desc limit 1;
  if not found or o.status not in ('cancelled', 'returned', 'refund_initiated', 'refunded') then
    raise exception 'not_refundable' using errcode = 'P0001';
  end if;
  select coalesce(sum(rf.amount_paise), 0) into v_refunded from public.refunds rf where rf.payment_id = p.id;
  -- A late payment refunded automatically in full (payments.refund_id) leaves nothing.
  if p.refund_id is not null and not exists (select 1 from public.refunds rf where rf.provider_refund_id = p.refund_id) then
    v_refunded := p.amount_paise;
  end if;
  return query select p.id, p.provider, p.provider_payment_id, p.amount_paise, greatest(p.amount_paise - v_refunded, 0);
end;
$$;
revoke execute on function public.admin_refund_check(uuid) from public, anon;
grant execute on function public.admin_refund_check(uuid) to authenticated;

-- Records a refund the provider has accepted (or one made in its dashboard). Admins only.
-- Links received returns to it, and moves the order to refund_initiated.
-- Raises P0001: forbidden, not_found, not_refundable, too_much, bad_returns, duplicate_refund.
create or replace function public.admin_record_refund(
  p_order_id uuid,
  p_provider_refund_id text,
  p_amount_paise bigint,
  p_reason text,
  p_return_ids uuid[] default '{}',
  p_is_mock boolean default false,
  p_recorded_only boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  v_id uuid;
  v_status public.order_status;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  select * into c from public.admin_refund_check(p_order_id);
  perform 1 from public.payments where id = c.payment_id for update;
  if p_amount_paise is null or p_amount_paise < 1 or p_amount_paise > c.refundable_paise then
    raise exception 'too_much' using errcode = 'P0001';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    v_reason := 'Refund';
  end if;
  if exists (select 1 from public.refunds where provider_refund_id = p_provider_refund_id) then
    raise exception 'duplicate_refund' using errcode = 'P0001';
  end if;
  if exists (select 1 from unnest(coalesce(p_return_ids, '{}')) x
              where not exists (select 1 from public.returns r where r.id = x and r.order_id = p_order_id
                                  and r.status = 'received' and r.refund_id is null)) then
    raise exception 'bad_returns' using errcode = 'P0001';
  end if;

  insert into public.refunds (order_id, payment_id, provider, provider_refund_id, amount_paise, reason, is_mock, recorded_only, created_by)
  values (p_order_id, c.payment_id, c.provider, p_provider_refund_id, p_amount_paise, left(v_reason, 500), p_is_mock, p_recorded_only, (select auth.uid()))
  returning id into v_id;
  update public.returns set refund_id = v_id where id = any (coalesce(p_return_ids, '{}'));
  update public.payments set status = 'refund_pending' where id = c.payment_id and status in ('captured', 'partially_refunded', 'refunded');

  select status into v_status from public.orders where id = p_order_id for update;
  perform set_config('indiekraft.status_note',
    'Refund of ₹' || to_char(p_amount_paise / 100.0, 'FM99999990.00') || ' started: ' || left(v_reason, 200), true);
  update public.orders
     set status = case when v_status in ('cancelled', 'returned') then 'refund_initiated'::public.order_status else status end,
         payment_status = 'refund_pending'
   where id = p_order_id;
  perform set_config('indiekraft.status_note', '', true);

  perform public.log_admin_action('order.refund', 'order', p_order_id::text,
    jsonb_build_object('refund_id', v_id, 'provider_refund_id', p_provider_refund_id, 'amount_paise', p_amount_paise,
                       'returns', to_jsonb(coalesce(p_return_ids, '{}')), 'recorded_only', p_recorded_only, 'mock', p_is_mock));
  return v_id;
end;
$$;
revoke execute on function public.admin_record_refund(uuid, text, bigint, text, uuid[], boolean, boolean) from public, anon;
grant execute on function public.admin_record_refund(uuid, text, bigint, text, uuid[], boolean, boolean) to authenticated;

-- The provider reports a refund completed (webhook refund.processed; also used for the mock
-- provider, which has no webhook). Handles refunds started here and the automatic full refund
-- of a late payment (payments.refund_id).
create or replace function public.mark_payment_refunded(p_refund_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
    v_status := case when coalesce(v_pending, false) then 'refund_pending'
                     when v_done >= pay.amount_paise then 'refunded'
                     else 'partially_refunded' end;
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
$$;
revoke execute on function public.mark_payment_refunded(text) from public, anon, authenticated;
grant execute on function public.mark_payment_refunded(text) to service_role;

-- Manual shipments follow the order: shipped, out for delivery, delivered, cancelled.
create or replace function public.sync_manual_shipment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is not distinct from old.status then
    return new;
  end if;
  update public.shipments s
     set status = case new.status
                    when 'shipped' then 'in_transit'::public.shipment_status
                    when 'out_for_delivery' then 'out_for_delivery'
                    when 'delivered' then 'delivered'
                    when 'cancelled' then 'cancelled'
                  end,
         shipped_at = case when new.status = 'shipped' then coalesce(s.shipped_at, now()) else s.shipped_at end,
         delivered_at = case when new.status = 'delivered' then coalesce(s.delivered_at, now()) else s.delivered_at end
   where s.order_id = new.id and s.provider = 'manual'
     and new.status in ('shipped', 'out_for_delivery', 'delivered', 'cancelled')
     and s.status not in ('delivered', 'cancelled');
  return new;
end;
$$;
revoke execute on function public.sync_manual_shipment() from public, anon, authenticated;
create trigger orders_sync_manual_shipment after update of status on public.orders
  for each row execute function public.sync_manual_shipment();

-- Customer accounts with their orders, for staff. Spend counts orders that were paid, less
-- completed refunds. p_user_id narrows to one account.
create or replace function public.admin_customers(
  p_search text default null,
  p_user_id uuid default null,
  p_limit int default 25,
  p_offset int default 0
)
returns table (
  id uuid, email text, full_name text, phone text, created_at timestamptz, last_sign_in_at timestamptz,
  role text, orders int, spent_paise bigint, last_order_at timestamptz, total bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_term text := nullif(lower(btrim(coalesce(p_search, ''))), '');
begin
  if not public.is_staff() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  return query
    with paid as (
      select o.user_id, o.id, o.total_paise, o.created_at
        from public.orders o
       where o.user_id is not null
         and exists (select 1 from public.payments p where p.order_id = o.id
                      and p.status in ('captured', 'refund_pending', 'partially_refunded', 'refunded'))
    ),
    agg as (
      select pd.user_id,
             count(*)::int as orders,
             (sum(pd.total_paise) - coalesce(sum((select coalesce(sum(r.amount_paise), 0) from public.refunds r
                                                  where r.order_id = pd.id and r.status = 'processed')), 0))::bigint as spent,
             max(pd.created_at) as last_order_at
        from paid pd group by pd.user_id
    )
    select u.id, u.email::text, pr.full_name, pr.phone, u.created_at, u.last_sign_in_at,
           (select string_agg(ur.role::text, ',' order by ur.role) from public.user_roles ur where ur.user_id = u.id),
           coalesce(a.orders, 0), coalesce(a.spent, 0)::bigint, a.last_order_at,
           count(*) over ()
      from auth.users u
      left join public.profiles pr on pr.id = u.id
      left join agg a on a.user_id = u.id
     where (p_user_id is null or u.id = p_user_id)
       and (v_term is null
            or position(v_term in lower(u.email)) > 0
            or position(v_term in lower(coalesce(pr.full_name, ''))) > 0
            or position(v_term in coalesce(pr.phone, '')) > 0)
     order by coalesce(a.last_order_at, u.created_at) desc, u.id
     limit least(greatest(p_limit, 1), 100)
    offset greatest(p_offset, 0);
end;
$$;
revoke execute on function public.admin_customers(text, uuid, int, int) from public, anon;
grant execute on function public.admin_customers(text, uuid, int, int) to authenticated;
