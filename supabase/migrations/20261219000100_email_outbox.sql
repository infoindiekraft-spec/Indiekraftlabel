-- P7.4 Transactional email: an outbox the database fills when something worth telling the
-- customer happens, and the server drains through the email provider (Resend, or the labelled
-- local test inbox). Rows are written by triggers in the same transaction as the change, so an
-- email is never lost because a request ended early, and never sent for a change that rolled
-- back. Sending happens later, outside the transaction.

create table public.email_outbox (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in (
    'order_confirmed', 'order_shipped', 'order_out_for_delivery', 'order_delivered',
    'ticket_received', 'ticket_reply', 'newsletter_confirm'
  )),
  -- The row the email is about: order id, ticket id, support message id or subscriber id.
  ref_id uuid not null,
  -- Kept for the record; the sender reads the live address from the referenced row.
  recipient extensions.citext not null check (char_length(recipient) <= 254),
  status text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'failed', 'skipped')),
  attempts int not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz not null default now(),
  provider_id text check (char_length(provider_id) <= 200),
  is_mock boolean not null default false,
  -- A short reason (never the email body or a provider response).
  last_error text check (char_length(last_error) <= 300),
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (kind, ref_id)
);
alter table public.email_outbox enable row level security;
create index email_outbox_due_idx on public.email_outbox (next_attempt_at) where status in ('queued', 'sending');
create index email_outbox_ref_idx on public.email_outbox (ref_id);
create trigger email_outbox_set_updated_at before update on public.email_outbox
  for each row execute function public.set_updated_at();

create policy "email_outbox: staff read" on public.email_outbox
  for select to authenticated using ((select public.is_staff()));

-- Queue (or re-queue) one email. A kind/ref pair is sent once; p_resend_after lets a repeat
-- request (newsletter sign-up again) send it again once that much time has passed.
create or replace function public.enqueue_email(p_kind text, p_ref_id uuid, p_recipient text, p_resend_after interval default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_recipient is null or btrim(p_recipient) = '' then
    return false;
  end if;
  insert into public.email_outbox (kind, ref_id, recipient)
  values (p_kind, p_ref_id, p_recipient)
  on conflict (kind, ref_id) do nothing
  returning id into v_id;
  if v_id is not null then
    return true;
  end if;
  if p_resend_after is null then
    return false;
  end if;
  update public.email_outbox
     set status = 'queued', attempts = 0, next_attempt_at = now(), last_error = null,
         provider_id = null, sent_at = null, recipient = p_recipient, created_at = now()
   where kind = p_kind and ref_id = p_ref_id
     and status in ('sent', 'failed', 'skipped')
     and updated_at < now() - p_resend_after
  returning id into v_id;
  return v_id is not null;
end;
$$;
revoke all on function public.enqueue_email(text, uuid, text, interval) from public, anon, authenticated;
grant execute on function public.enqueue_email(text, uuid, text, interval) to service_role;

-- Orders: confirmation once paid, then the shipping milestones. When a courier update moves an
-- order through several steps at once, only the latest unsent milestone email goes out.
create or replace function public.order_status_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind text;
begin
  if new.status is not distinct from old.status then
    return new;
  end if;
  v_kind := case
    when new.status = 'confirmed' and old.status in ('pending_payment', 'payment_failed') then 'order_confirmed'
    when new.status = 'shipped' then 'order_shipped'
    when new.status = 'out_for_delivery' then 'order_out_for_delivery'
    when new.status = 'delivered' then 'order_delivered'
  end;
  if v_kind is null then
    return new;
  end if;
  if v_kind in ('order_out_for_delivery', 'order_delivered') then
    update public.email_outbox
       set status = 'skipped', last_error = 'superseded by a later update'
     where ref_id = new.id and status = 'queued'
       and kind in ('order_shipped', 'order_out_for_delivery') and kind <> v_kind;
  end if;
  perform public.enqueue_email(v_kind, new.id, new.email);
  return new;
end;
$$;
revoke all on function public.order_status_email() from public, anon, authenticated;
create trigger orders_status_email after update of status on public.orders
  for each row execute function public.order_status_email();

-- Support: a receipt for every new ticket, and every staff reply.
create or replace function public.ticket_created_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.enqueue_email('ticket_received', new.id, new.email);
  return new;
end;
$$;
revoke all on function public.ticket_created_email() from public, anon, authenticated;
create trigger support_tickets_created_email after insert on public.support_tickets
  for each row execute function public.ticket_created_email();

create or replace function public.ticket_reply_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
begin
  if new.author <> 'agent' then
    return new;
  end if;
  select email into v_email from public.support_tickets where id = new.ticket_id;
  perform public.enqueue_email('ticket_reply', new.id, v_email);
  return new;
end;
$$;
revoke all on function public.ticket_reply_email() from public, anon, authenticated;
create trigger support_messages_reply_email after insert on public.support_messages
  for each row execute function public.ticket_reply_email();

-- Newsletter: double opt-in. Only hashes of the confirm and unsubscribe links are stored;
-- the sender makes fresh links each time it sends the confirmation.
alter table public.newsletter_subscribers
  add column confirm_token_hash text check (confirm_token_hash ~ '^[0-9a-f]{64}$'),
  add column unsubscribe_token_hash text check (unsubscribe_token_hash ~ '^[0-9a-f]{64}$'),
  add column tokens_issued_at timestamptz;
create unique index newsletter_confirm_token_idx on public.newsletter_subscribers (confirm_token_hash);
create unique index newsletter_unsubscribe_token_idx on public.newsletter_subscribers (unsubscribe_token_hash);

-- Sign-up: 'queued' (a confirmation email is on its way), 'recent' (one was sent in the last
-- ten minutes) or 'subscribed' (already confirmed; nothing sent).
create or replace function public.newsletter_signup(p_email text, p_source text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sub public.newsletter_subscribers%rowtype;
begin
  insert into public.newsletter_subscribers (email, source)
  values (p_email, p_source)
  on conflict (email) do nothing;
  select * into v_sub from public.newsletter_subscribers where email operator(extensions.=) p_email::extensions.citext for update;
  if v_sub.confirmed_at is not null and v_sub.unsubscribed_at is null then
    return 'subscribed';
  end if;
  if v_sub.unsubscribed_at is not null then
    -- Coming back after unsubscribing: confirm again before anything is sent.
    update public.newsletter_subscribers
       set unsubscribed_at = null, confirmed_at = null, source = coalesce(p_source, source)
     where id = v_sub.id;
  end if;
  if public.enqueue_email('newsletter_confirm', v_sub.id, v_sub.email, interval '10 minutes') then
    return 'queued';
  end if;
  return 'recent';
end;
$$;
revoke all on function public.newsletter_signup(text, text) from public, anon, authenticated;
grant execute on function public.newsletter_signup(text, text) to service_role;

-- Link clicks. Confirming works for 7 days after the email; unsubscribing always works.
create or replace function public.newsletter_confirm(p_token_hash text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sub public.newsletter_subscribers%rowtype;
begin
  select * into v_sub from public.newsletter_subscribers where confirm_token_hash = p_token_hash for update;
  if not found then
    return 'invalid';
  end if;
  if v_sub.unsubscribed_at is not null then
    return 'unsubscribed';
  end if;
  if v_sub.confirmed_at is not null then
    return 'confirmed';
  end if;
  if v_sub.tokens_issued_at < now() - interval '7 days' then
    return 'expired';
  end if;
  update public.newsletter_subscribers set confirmed_at = now() where id = v_sub.id;
  return 'confirmed';
end;
$$;
revoke all on function public.newsletter_confirm(text) from public, anon, authenticated;
grant execute on function public.newsletter_confirm(text) to service_role;

create or replace function public.newsletter_unsubscribe(p_token_hash text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.newsletter_subscribers
     set unsubscribed_at = coalesce(unsubscribed_at, now())
   where unsubscribe_token_hash = p_token_hash;
  return case when found then 'unsubscribed' else 'invalid' end;
end;
$$;
revoke all on function public.newsletter_unsubscribe(text) from public, anon, authenticated;
grant execute on function public.newsletter_unsubscribe(text) to service_role;

-- The sender takes a batch: emails due now, plus any stuck in 'sending' for 15 minutes (a crashed
-- run; the provider's idempotency key stops a double send). Emails still unsent after two days
-- are dropped: a late "your order is confirmed" helps no one.
create or replace function public.claim_emails(p_limit int default 20)
returns setof public.email_outbox
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.email_outbox
     set status = 'skipped', last_error = 'expired before it could be sent'
   where status in ('queued', 'sending') and created_at < now() - interval '2 days';
  return query
  update public.email_outbox o
     set status = 'sending', attempts = o.attempts + 1
   where o.id in (
     select e.id from public.email_outbox e
      where (e.status = 'queued' and e.next_attempt_at <= now())
         or (e.status = 'sending' and e.updated_at < now() - interval '15 minutes')
      order by e.next_attempt_at
      limit least(greatest(coalesce(p_limit, 20), 1), 100)
        for update skip locked
   )
  returning o.*;
end;
$$;
revoke all on function public.claim_emails(int) from public, anon, authenticated;
grant execute on function public.claim_emails(int) to service_role;

-- How a send went. 'retry' waits longer each time and gives up after five attempts.
create or replace function public.finish_email(p_id uuid, p_result text, p_provider_id text default null, p_is_mock boolean default false, p_error text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_result not in ('sent', 'retry', 'failed', 'skipped') then
    raise exception 'bad result %', p_result using errcode = '22023';
  end if;
  update public.email_outbox
     set status = case
           when p_result = 'retry' and attempts >= 5 then 'failed'
           when p_result = 'retry' then 'queued'
           else p_result end,
         next_attempt_at = case when p_result = 'retry' then now() + make_interval(mins => 5 * attempts * attempts) else next_attempt_at end,
         provider_id = case when p_result = 'sent' then left(p_provider_id, 200) else provider_id end,
         is_mock = case when p_result = 'sent' then coalesce(p_is_mock, false) else is_mock end,
         sent_at = case when p_result = 'sent' then now() else sent_at end,
         last_error = case when p_result = 'sent' then null else left(p_error, 300) end
   where id = p_id and status = 'sending';
end;
$$;
revoke all on function public.finish_email(uuid, text, text, boolean, text) from public, anon, authenticated;
grant execute on function public.finish_email(uuid, text, text, boolean, text) to service_role;
