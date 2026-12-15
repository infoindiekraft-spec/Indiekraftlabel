-- P4.7 Webhooks, reconciliation and refunds of late payments.

alter table public.payments
  add column refund_id text unique,
  add column refunded_at timestamptz;

-- Webhook idempotency. Returns 'process' for a new event (or one whose earlier processing
-- failed, so a redelivery retries it) and 'duplicate' for one already processed.
create or replace function public.begin_payment_event(
  p_provider text,
  p_event_id text,
  p_event_type text,
  p_payload jsonb
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  done timestamptz;
begin
  insert into public.payment_events (provider, provider_event_id, event_type, payload)
  values (p_provider, p_event_id, p_event_type, coalesce(p_payload, '{}'::jsonb))
  on conflict (provider_event_id) do nothing;
  if found then
    return 'process';
  end if;
  select processed_at into done from public.payment_events where provider_event_id = p_event_id;
  return case when done is null then 'process' else 'duplicate' end;
end;
$$;

-- Records the outcome of processing an event. p_processed = false leaves it to be retried on
-- the next delivery; an error with p_processed = true is kept for staff (retrying won't help).
create or replace function public.finish_payment_event(p_event_id text, p_provider_order_id text, p_error text, p_processed boolean)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.payment_events e
     set processed_at = case when p_processed then now() else null end,
         error = left(p_error, 500),
         payment_id = coalesce(e.payment_id, (select p.id from public.payments p where p.provider_order_id = p_provider_order_id))
   where e.provider_event_id = p_event_id;
$$;

-- A refund was requested from the provider for a captured payment (late payment).
create or replace function public.mark_payment_refund(p_provider_order_id text, p_refund_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  pay record;
begin
  select * into pay from public.payments where provider_order_id = p_provider_order_id for update;
  if not found or pay.status not in ('captured', 'refund_pending') then
    return;
  end if;
  update public.payments set status = 'refund_pending', refund_id = coalesce(refund_id, p_refund_id) where id = pay.id;
  update public.orders set status = 'refund_initiated', payment_status = 'refund_pending'
   where id = pay.order_id and status = 'cancelled';
end;
$$;

-- The provider reports the refund completed.
create or replace function public.mark_payment_refunded(p_refund_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  pay record;
begin
  select * into pay from public.payments where refund_id = p_refund_id for update;
  if not found or pay.status = 'refunded' then
    return;
  end if;
  update public.payments set status = 'refunded', refunded_at = now() where id = pay.id;
  update public.orders set status = 'refunded', payment_status = 'refunded'
   where id = pay.order_id and status = 'refund_initiated';
end;
$$;

-- Payments worth asking the provider about: the order still awaits payment (or is cancelled
-- but the payment was never seen captured), and the attempt is older than a few minutes.
create or replace function public.payments_to_reconcile(p_older_than_minutes int default 5, p_limit int default 50)
returns table (provider text, provider_order_id text, order_number text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.provider, p.provider_order_id, o.order_number
  from public.payments p
  join public.orders o on o.id = p.order_id
  where p.status in ('created', 'failed')
    and o.status in ('pending_payment', 'payment_failed', 'cancelled')
    and p.created_at < now() - make_interval(mins => p_older_than_minutes)
    and p.created_at > now() - interval '7 days'
  order by p.created_at
  limit p_limit;
$$;

revoke all on function public.begin_payment_event(text, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.finish_payment_event(text, text, text, boolean) from public, anon, authenticated;
revoke all on function public.mark_payment_refund(text, text) from public, anon, authenticated;
revoke all on function public.mark_payment_refunded(text) from public, anon, authenticated;
revoke all on function public.payments_to_reconcile(int, int) from public, anon, authenticated;
grant execute on function public.begin_payment_event(text, text, text, jsonb) to service_role;
grant execute on function public.finish_payment_event(text, text, text, boolean) to service_role;
grant execute on function public.mark_payment_refund(text, text) to service_role;
grant execute on function public.mark_payment_refunded(text) to service_role;
grant execute on function public.payments_to_reconcile(int, int) to service_role;
