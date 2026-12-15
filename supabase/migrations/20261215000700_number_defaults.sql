-- P3.5 Order and ticket numbers as column defaults (instead of triggers), so inserts
-- need not supply them and generated types mark them optional.

create or replace function public.next_order_number()
returns text
language sql
volatile
set search_path = ''
as $$
  select 'IK-' || to_char(now() at time zone 'Asia/Kolkata', 'YYYY') || '-'
         || lpad(nextval('public.order_number_seq')::text, 6, '0');
$$;

create or replace function public.next_ticket_number()
returns text
language sql
volatile
set search_path = ''
as $$
  select 'TK-' || lpad(nextval('public.ticket_number_seq')::text, 6, '0');
$$;

-- Defaults run with the inserting role's privileges; only trusted server code inserts
-- orders and tickets, but keep the functions callable for every role that can insert.
revoke execute on function public.next_order_number() from public, anon;
revoke execute on function public.next_ticket_number() from public, anon;
grant execute on function public.next_order_number() to authenticated, service_role;
grant execute on function public.next_ticket_number() to authenticated, service_role;

alter table public.orders alter column order_number set default public.next_order_number();
alter table public.support_tickets alter column ticket_number set default public.next_ticket_number();

drop trigger orders_assign_number on public.orders;
drop trigger support_tickets_assign_number on public.support_tickets;
drop function public.assign_order_number();
drop function public.assign_ticket_number();
