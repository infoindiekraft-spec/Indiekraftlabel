-- P4.4 Store settings: one row, readable by everyone, changed only by admins.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email, aud, role) values
  ('d0000000-0000-0000-0000-000000000001', 'cust@example.com', 'authenticated', 'authenticated'),
  ('d0000000-0000-0000-0000-000000000002', 'boss@example.com', 'authenticated', 'authenticated');
insert into public.user_roles (user_id, role) values ('d0000000-0000-0000-0000-000000000002', 'admin');

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  if uid is null then
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    set local role anon;
  else
    perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
    set local role authenticated;
  end if;
end $$;
grant execute on function pg_temp.act_as(uuid) to anon, authenticated;

select throws_ok($$ insert into public.store_settings (id) values (false) $$, '23514', null, 'only one settings row can exist');
select throws_ok($$ update public.store_settings set gst_low_rate_bp = 2000, gst_high_rate_bp = 1000 $$, '23514', null,
  'low rate cannot exceed high rate');

select pg_temp.act_as(null);
select is((select prices_include_gst from public.store_settings), true, 'anon can read settings (defaults: prices include GST)');
select is_empty($$ update public.store_settings set shipping_fee_paise = 1 returning 1 $$, 'anon cannot change settings');

reset role;
select pg_temp.act_as('d0000000-0000-0000-0000-000000000001');
select is_empty($$ update public.store_settings set shipping_fee_paise = 1 returning 1 $$, 'customer cannot change settings');

reset role;
select pg_temp.act_as('d0000000-0000-0000-0000-000000000002');
select isnt_empty($$ update public.store_settings set shipping_fee_paise = 4900 returning 1 $$, 'admin can change settings');
select is_empty($$ delete from public.store_settings returning 1 $$, 'not even an admin can delete the settings row');

select * from finish();
rollback;
