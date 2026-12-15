-- P6.1 AI conversation storage: who can read and write, limits, activity and purging.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email, aud, role) values
  ('fb000000-0000-0000-0000-000000000001', 'ai-a@example.com', 'authenticated', 'authenticated'),
  ('fb000000-0000-0000-0000-000000000002', 'ai-b@example.com', 'authenticated', 'authenticated'),
  ('fb000000-0000-0000-0000-000000000003', 'ai-staff@example.com', 'authenticated', 'authenticated');
insert into public.user_roles (user_id, role) values ('fb000000-0000-0000-0000-000000000003', 'staff');

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;
grant execute on function pg_temp.act_as(uuid) to authenticated;

-- Written by the server (service role, which this test runs as).
insert into public.ai_conversations (id, user_id, kind, updated_at) values
  ('fb100000-0000-0000-0000-000000000001', 'fb000000-0000-0000-0000-000000000001', 'stylist', now() - interval '40 days'),
  ('fb100000-0000-0000-0000-000000000002', 'fb000000-0000-0000-0000-000000000002', 'support', now() - interval '40 days');
insert into public.ai_conversations (id, session_key, kind) values
  ('fb100000-0000-0000-0000-000000000003', repeat('a', 64), 'stylist');
insert into public.ai_messages (conversation_id, role, content) values
  ('fb100000-0000-0000-0000-000000000001', 'user', 'Linen for a wedding?'),
  ('fb100000-0000-0000-0000-000000000002', 'user', 'Where is my order?');

select throws_ok($$ insert into public.ai_conversations (session_key, kind) values ('not-a-hash', 'stylist') $$,
  '23514', null, 'guest keys must be SHA-256 hashes');
select throws_ok($$ insert into public.ai_messages (conversation_id, role, content) values ('fb100000-0000-0000-0000-000000000001', 'user', '') $$,
  '23514', null, 'empty messages are refused');
select throws_ok($$ insert into public.ai_messages (conversation_id, role, content) values ('fb100000-0000-0000-0000-000000000001', 'user', repeat('x', 20001)) $$,
  '23514', null, 'very long messages are refused');
select throws_ok($$ insert into public.ai_messages (conversation_id, role, content, provider) values ('fb100000-0000-0000-0000-000000000001', 'assistant', 'x', 'other') $$,
  '23514', null, 'only known providers are recorded');
select throws_ok($$ insert into public.ai_messages (conversation_id, role, content, tool_name) values ('fb100000-0000-0000-0000-000000000001', 'tool', 'ok', 'Drop Table') $$,
  '23514', null, 'tool names are plain identifiers');

-- A new message marks the conversation as active again.
insert into public.ai_messages (conversation_id, role, content) values ('fb100000-0000-0000-0000-000000000002', 'assistant', 'Let me check.');
select ok((select updated_at > now() - interval '1 minute' from public.ai_conversations where id = 'fb100000-0000-0000-0000-000000000002'),
  'messages keep the conversation active');

-- Customers read only their own; nobody but the server writes.
select pg_temp.act_as('fb000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.ai_conversations), 1, 'a customer sees only their own conversations');
select is((select count(*)::int from public.ai_messages), 1, 'a customer reads only their own messages');
select throws_ok($$ insert into public.ai_messages (conversation_id, role, content) values ('fb100000-0000-0000-0000-000000000001', 'assistant', 'fake') $$,
  '42501', null, 'customers cannot write assistant messages');
select throws_ok($$ select public.purge_ai_conversations(1) $$, '42501', null, 'customers cannot purge conversations');
reset role;
set local role anon;
select is((select count(*)::int from public.ai_conversations), 0, 'visitors read no conversations');
reset role;
select pg_temp.act_as('fb000000-0000-0000-0000-000000000003');
select ok((select count(*) >= 3 from public.ai_conversations), 'staff can read conversations (support review)');
reset role;

-- Purging removes only conversations idle for longer than the given days, with their messages.
-- (Backdate conversation 1; the updated_at trigger is paused so the date sticks.)
alter table public.ai_conversations disable trigger ai_conversations_updated_at;
update public.ai_conversations set updated_at = now() - interval '40 days' where id = 'fb100000-0000-0000-0000-000000000001';
alter table public.ai_conversations enable trigger ai_conversations_updated_at;
select ok(public.purge_ai_conversations(30) >= 1, 'idle conversations are purged');
select results_eq(
  $$ select id::text from public.ai_conversations where id::text like 'fb100000-%' order by id $$,
  $$ values ('fb100000-0000-0000-0000-000000000002'), ('fb100000-0000-0000-0000-000000000003') $$,
  'only the idle conversation went; active ones stay');

select * from finish();
rollback;
