-- P5.7 Content, settings, team roles and the audit log.
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

insert into auth.users (id, email, aud, role) values
  ('fa000000-0000-0000-0000-000000000001', 'cnt-customer@example.com', 'authenticated', 'authenticated'),
  ('fa000000-0000-0000-0000-000000000002', 'cnt-staff@example.com', 'authenticated', 'authenticated'),
  ('fa000000-0000-0000-0000-000000000003', 'cnt-admin@example.com', 'authenticated', 'authenticated');
-- Only this test's admin, so "last admin" can be checked.
delete from public.user_roles where role = 'admin';
insert into public.user_roles (user_id, role) values
  ('fa000000-0000-0000-0000-000000000002', 'staff'), ('fa000000-0000-0000-0000-000000000003', 'admin');

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;
grant execute on function pg_temp.act_as(uuid) to authenticated;
create function pg_temp.last_audit(p_action text) returns jsonb language sql security definer as $$
  select jsonb_build_object('entity_id', entity_id, 'diff', diff, 'actor', actor_id)
    from public.audit_logs where action = p_action and created_at >= now() order by id desc limit 1
$$;
grant execute on function pg_temp.last_audit(text) to authenticated;
create function pg_temp.audit_count(p_action text) returns int language sql security definer as $$
  select count(*)::int from public.audit_logs where action = p_action and created_at >= now()
$$;
grant execute on function pg_temp.audit_count(text) to authenticated;

-- Content ------------------------------------------------------------------------
delete from public.site_content where key = 'announcement';
select pg_temp.act_as('fa000000-0000-0000-0000-000000000002');
select throws_ok($$ insert into public.site_content (key, data, is_published) values ('announcement', '{"text": "x"}', true) $$,
  '42501', null, 'staff cannot change site content');
reset role;
select pg_temp.act_as('fa000000-0000-0000-0000-000000000003');
insert into public.site_content (key, data, is_published) values ('announcement', '{"enabled": true, "text": "Hello", "href": "/collections"}', true);
select is(pg_temp.last_audit('content.create') ->> 'entity_id', 'announcement', 'creating content is logged by key');
update public.site_content set data = '{"enabled": true, "text": "Winter edit", "href": "/collections"}' where key = 'announcement';
select is(pg_temp.last_audit('content.update') -> 'diff', '{"text": ["Hello", "Winter edit"]}'::jsonb, 'only changed fields are logged, old and new');
update public.site_content set data = data where key = 'announcement';
select is(pg_temp.audit_count('content.update'), 1, 'saving without changes is not logged');
select throws_ok($$ update public.site_content set data = jsonb_build_object('text', repeat('x', 100001)) where key = 'announcement' $$,
  '23514', null, 'content is size-limited');
reset role;

set local role anon;
select is((select data ->> 'text' from public.site_content where key = 'announcement'), 'Winter edit', 'visitors read published content');
reset role;
update public.site_content set is_published = false where key = 'announcement';
set local role anon;
select is((select count(*)::int from public.site_content where key = 'announcement'), 0, 'visitors cannot read unpublished content');
reset role;

-- Settings -----------------------------------------------------------------------
-- Start from the defaults, whatever earlier local runs left behind.
update public.store_settings set shipping_fee_paise = 0, return_window_days = null where id;
select pg_temp.act_as('fa000000-0000-0000-0000-000000000002');
update public.store_settings set shipping_fee_paise = 9900 where id;
reset role;
select is((select shipping_fee_paise from public.store_settings), 0::bigint, 'staff cannot change store settings');
select pg_temp.act_as('fa000000-0000-0000-0000-000000000003');
update public.store_settings set shipping_fee_paise = 9900, return_window_days = 7 where id;
select is(pg_temp.last_audit('settings.update') -> 'diff', '{"shipping_fee_paise": [0, 9900], "return_window_days": [null, 7]}'::jsonb,
  'settings changes are logged with old and new values');
reset role;

-- Team ---------------------------------------------------------------------------
select pg_temp.act_as('fa000000-0000-0000-0000-000000000002');
select throws_ok($$ select * from public.admin_team() $$, 'P0001', 'forbidden', 'staff cannot see the team');
select throws_ok($$ select public.admin_set_role('cnt-customer@example.com', 'staff', true) $$, 'P0001', 'forbidden', 'staff cannot give roles');
reset role;
select pg_temp.act_as('fa000000-0000-0000-0000-000000000003');
select is((select count(*)::int from public.admin_team() where email like 'cnt-%'), 2, 'admins see everyone with a role');
select is(public.admin_set_role(' CNT-Customer@example.com ', 'staff', true), 'fa000000-0000-0000-0000-000000000001'::uuid,
  'an admin gives a role by email, whatever its case');
select is(pg_temp.last_audit('role.grant') -> 'diff', '{"role": "staff", "email": "cnt-customer@example.com"}'::jsonb, 'role grants are logged');
select throws_ok($$ select public.admin_set_role('nobody@example.com', 'staff', true) $$, 'P0001', 'not_found', 'unknown emails are refused');
select throws_ok($$ select public.admin_set_role('cnt-admin@example.com', 'admin', false) $$, 'P0001', 'own_admin', 'admins cannot remove their own admin role');
select public.admin_set_role('cnt-customer@example.com', 'staff', false);
select is((select count(*)::int from public.audit_logs where action = 'role.revoke' and entity_id = 'fa000000-0000-0000-0000-000000000001' and created_at >= now()), 1, 'role removals are logged');
reset role;
-- With a second admin removing the only other admin.
insert into public.user_roles (user_id, role) values ('fa000000-0000-0000-0000-000000000002', 'admin');
delete from public.user_roles where user_id = 'fa000000-0000-0000-0000-000000000003' and role = 'admin';
select pg_temp.act_as('fa000000-0000-0000-0000-000000000002');
select throws_ok($$ select public.admin_set_role('cnt-staff@example.com', 'admin', false) $$, 'P0001', 'own_admin', 'still cannot remove yourself');
reset role;
-- last_admin: the only admin left cannot be removed (asked by a second admin who is then removed first).
insert into public.user_roles (user_id, role) values ('fa000000-0000-0000-0000-000000000003', 'admin');
select pg_temp.act_as('fa000000-0000-0000-0000-000000000003');
select public.admin_set_role('cnt-staff@example.com', 'admin', false);
select throws_ok($$ select public.admin_set_role('cnt-admin@example.com', 'admin', false) $$, 'P0001', 'own_admin', 'the remaining admin is protected');
reset role;

-- Audit log ----------------------------------------------------------------------
select pg_temp.act_as('fa000000-0000-0000-0000-000000000002');
select throws_ok($$ select * from public.admin_audit_log() $$, 'P0001', 'forbidden', 'staff cannot read the audit log');
reset role;
select pg_temp.act_as('fa000000-0000-0000-0000-000000000003');
select is((select actor_email from public.admin_audit_log('settings', null, 1, 0)), 'cnt-admin@example.com', 'the log shows who made a change');
select is((select count(*)::int from public.admin_audit_log('content', 'announcement', 50, 0) where created_at >= now()), 3,
  'the log filters by kind and searches the entity id (create, edit, unpublish)');
reset role;

select * from finish();
rollback;
