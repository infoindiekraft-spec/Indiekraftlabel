-- P5.1 Admin foundation: audit log writes go through log_admin_action, with the real actor.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email, aud, role) values
  ('c5000000-0000-0000-0000-000000000001', 'customer-admin@example.com', 'authenticated', 'authenticated'),
  ('c5000000-0000-0000-0000-000000000002', 'staff-admin@example.com', 'authenticated', 'authenticated'),
  ('c5000000-0000-0000-0000-000000000003', 'owner-admin@example.com', 'authenticated', 'authenticated');
insert into public.user_roles (user_id, role) values
  ('c5000000-0000-0000-0000-000000000002', 'staff'),
  ('c5000000-0000-0000-0000-000000000003', 'admin');

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;
grant execute on function pg_temp.act_as(uuid) to authenticated;

set local role anon;
select throws_ok($$ select public.log_admin_action('product.publish', 'product', 'x') $$, '42501', null, 'the public cannot write the audit log');
reset role;

select pg_temp.act_as('c5000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.log_admin_action('product.publish', 'product', 'x') $$, 'P0001', 'forbidden', 'a customer cannot write the audit log');
select throws_ok($$ insert into public.audit_logs (action, entity) values ('fake.entry', 'product') $$, '42501', null, 'nobody inserts directly');
select is_empty($$ select 1 from public.audit_logs $$, 'a customer cannot read the audit log');
reset role;

select pg_temp.act_as('c5000000-0000-0000-0000-000000000002');
select lives_ok($$ select public.log_admin_action('product.publish', 'product', 'p-1', '{"status": ["draft", "active"]}') $$, 'staff can record an action');
select throws_ok($$ select public.log_admin_action('DROP TABLE', 'product') $$, 'P0001', 'invalid_audit_entry', 'action names are checked');
select is_empty($$ select 1 from public.audit_logs $$, 'staff cannot read the audit log');
reset role;

select pg_temp.act_as('c5000000-0000-0000-0000-000000000003');
select is((select actor_id::text || ' ' || action || ' ' || entity_id from public.audit_logs where entity_id = 'p-1'),
  'c5000000-0000-0000-0000-000000000002 product.publish p-1', 'admin reads it; the actor is the signed-in staff member');
select is((select diff from public.audit_logs where entity_id = 'p-1'), '{"status": ["draft", "active"]}'::jsonb, 'the change is kept');
reset role;

select * from finish();
rollback;
