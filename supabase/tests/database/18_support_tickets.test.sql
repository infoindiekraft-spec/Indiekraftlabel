-- P6.4 Support tickets: last activity, customer replies on their own tickets, staff replies.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

insert into auth.users (id, email, aud, role) values
  ('f6000000-0000-0000-0000-000000000001', 'ticket-owner@example.com', 'authenticated', 'authenticated'),
  ('f6000000-0000-0000-0000-000000000002', 'ticket-other@example.com', 'authenticated', 'authenticated'),
  ('f6000000-0000-0000-0000-000000000003', 'ticket-staff@example.com', 'authenticated', 'authenticated');
insert into public.user_roles (user_id, role) values ('f6000000-0000-0000-0000-000000000003', 'staff');
insert into public.support_tickets (id, user_id, email, category, subject, description, status) values
  ('f7000000-0000-0000-0000-000000000001', 'f6000000-0000-0000-0000-000000000001', 'ticket-owner@example.com', 'delivery', 'Late parcel', 'Where is it?', 'pending_customer'),
  ('f7000000-0000-0000-0000-000000000002', 'f6000000-0000-0000-0000-000000000001', 'ticket-owner@example.com', 'other', 'Old', 'Done', 'closed'),
  ('f7000000-0000-0000-0000-000000000003', null, 'guest@example.com', 'other', 'Guest', 'Hello', 'open');

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;
grant execute on function pg_temp.act_as(uuid) to authenticated;
create function pg_temp.ticket(p uuid) returns text language sql security definer as $$
  select status || '/' || coalesce(last_author, '-') from public.support_tickets where id = p
$$;
grant execute on function pg_temp.ticket(uuid) to authenticated;

-- Customer replies (service role, as the server calls it).
select is(public.ticket_customer_reply('f7000000-0000-0000-0000-000000000001', 'f6000000-0000-0000-0000-000000000001', '  It still has not come.  '), 'ok', 'the owner can reply');
select is(pg_temp.ticket('f7000000-0000-0000-0000-000000000001'), 'open/customer', 'a reply puts a waiting ticket back in the queue and records who spoke last');
select is((select body from public.support_messages where ticket_id = 'f7000000-0000-0000-0000-000000000001'), 'It still has not come.', 'the reply is stored trimmed, as the customer');
select is(public.ticket_customer_reply('f7000000-0000-0000-0000-000000000001', 'f6000000-0000-0000-0000-000000000002', 'Me too'), 'not_found', 'another customer cannot reply');
select is(public.ticket_customer_reply('f7000000-0000-0000-0000-000000000003', null, 'Hi'), 'not_found', 'nobody can reply on a guest ticket online');
select is(public.ticket_customer_reply('f7000000-0000-0000-0000-000000000002', 'f6000000-0000-0000-0000-000000000001', 'Again'), 'closed', 'closed tickets take no replies');
select is(public.ticket_customer_reply('f7000000-0000-0000-0000-000000000001', 'f6000000-0000-0000-0000-000000000001', '   '), 'bad_body', 'empty replies are refused');
select is(public.ticket_customer_reply('f7000000-0000-0000-0000-000000000001', 'f6000000-0000-0000-0000-000000000001', repeat('x', 5001)), 'bad_body', 'oversized replies are refused');
update public.support_tickets set status = 'resolved' where id = 'f7000000-0000-0000-0000-000000000001';
do $$ begin perform public.ticket_customer_reply('f7000000-0000-0000-0000-000000000001', 'f6000000-0000-0000-0000-000000000001', 'Actually, one more thing'); end $$;
select is(pg_temp.ticket('f7000000-0000-0000-0000-000000000001'), 'open/customer', 'replying to a resolved ticket reopens it');

-- Customers cannot call the reply functions themselves or write messages.
select pg_temp.act_as('f6000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.ticket_customer_reply('f7000000-0000-0000-0000-000000000001', 'f6000000-0000-0000-0000-000000000001', 'x') $$, '42501', null, 'customers cannot call the customer reply directly');
select throws_ok($$ select public.ticket_staff_reply('f7000000-0000-0000-0000-000000000001', 'Pretend team reply') $$, '42501', null, 'customers cannot reply as the team');
select throws_ok($$ insert into public.support_messages (ticket_id, author, body) values ('f7000000-0000-0000-0000-000000000001', 'agent', 'fake') $$, '42501', null, 'customers cannot write messages');
select is((select count(*)::int from public.support_messages where ticket_id = 'f7000000-0000-0000-0000-000000000001'), 2, 'the owner reads their own thread');
reset role;
select pg_temp.act_as('f6000000-0000-0000-0000-000000000002');
select is((select count(*)::int from public.support_messages where ticket_id = 'f7000000-0000-0000-0000-000000000001'), 0, 'another customer reads none of it');
reset role;

-- Staff replies.
select pg_temp.act_as('f6000000-0000-0000-0000-000000000003');
select is(public.ticket_staff_reply('f7000000-0000-0000-0000-000000000001', 'It is with the courier.'), 'ok', 'staff can reply');
select is(pg_temp.ticket('f7000000-0000-0000-0000-000000000001'), 'pending_customer/agent', 'a staff reply waits on the customer by default');
select is((select author_id from public.support_messages where body = 'It is with the courier.'), 'f6000000-0000-0000-0000-000000000003'::uuid, 'the reply records which staff member wrote it');
select is(public.ticket_staff_reply('f7000000-0000-0000-0000-000000000003', 'Sorted.', 'resolved'), 'ok', 'staff can reply and resolve in one step');
reset role;

select * from finish();
rollback;
