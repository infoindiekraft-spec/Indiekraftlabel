-- P6.4 Support tickets: who spoke last (for the "needs a reply" queue) and replies that
-- add a message and move the status in one step.

alter table public.support_tickets
  add column last_message_at timestamptz,
  add column last_author text check (last_author in ('customer', 'agent', 'assistant')),
  add constraint support_tickets_resolution_notes_length check (char_length(resolution_notes) <= 2000);

-- Existing tickets: take their latest message.
update public.support_tickets t
   set last_message_at = m.created_at, last_author = m.author
  from (
    select distinct on (ticket_id) ticket_id, created_at, author
      from public.support_messages
     order by ticket_id, created_at desc
  ) m
 where m.ticket_id = t.id;

create index support_tickets_queue_idx on public.support_tickets (status, last_message_at desc);

create or replace function public.support_ticket_touch()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.support_tickets
     set last_message_at = new.created_at, last_author = new.author
   where id = new.ticket_id;
  return new;
end;
$$;
revoke all on function public.support_ticket_touch() from public, anon, authenticated;
create trigger support_messages_touch_ticket after insert on public.support_messages
  for each row execute function public.support_ticket_touch();

-- A signed-in customer replies on their own ticket. Closed tickets take no replies; a reply
-- to a ticket waiting on the customer, or one marked resolved, puts it back in the queue.
-- Service role only (the server checks the session and passes the user id).
create or replace function public.ticket_customer_reply(p_ticket_id uuid, p_user_id uuid, p_body text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ticket public.support_tickets%rowtype;
  v_body text := btrim(coalesce(p_body, ''));
begin
  if char_length(v_body) not between 1 and 5000 then
    return 'bad_body';
  end if;
  select * into v_ticket from public.support_tickets where id = p_ticket_id for update;
  if not found or v_ticket.user_id is distinct from p_user_id or p_user_id is null then
    return 'not_found';
  end if;
  if v_ticket.status = 'closed' then
    return 'closed';
  end if;
  insert into public.support_messages (ticket_id, author, author_id, body)
  values (p_ticket_id, 'customer', p_user_id, v_body);
  if v_ticket.status in ('pending_customer', 'resolved') then
    update public.support_tickets set status = 'open' where id = p_ticket_id;
  end if;
  return 'ok';
end;
$$;
revoke all on function public.ticket_customer_reply(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.ticket_customer_reply(uuid, uuid, text) to service_role;

-- Staff reply as themselves and optionally set the status (default: waiting on the customer).
create or replace function public.ticket_staff_reply(p_ticket_id uuid, p_body text, p_status public.ticket_status default 'pending_customer')
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.ticket_status;
  v_body text := btrim(coalesce(p_body, ''));
begin
  if not public.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if char_length(v_body) not between 1 and 5000 then
    return 'bad_body';
  end if;
  select status into v_status from public.support_tickets where id = p_ticket_id for update;
  if not found then
    return 'not_found';
  end if;
  insert into public.support_messages (ticket_id, author, author_id, body)
  values (p_ticket_id, 'agent', auth.uid(), v_body);
  update public.support_tickets set status = coalesce(p_status, v_status) where id = p_ticket_id;
  return 'ok';
end;
$$;
revoke all on function public.ticket_staff_reply(uuid, text, public.ticket_status) from public, anon;
grant execute on function public.ticket_staff_reply(uuid, text, public.ticket_status) to authenticated;
