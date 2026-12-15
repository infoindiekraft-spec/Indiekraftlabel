-- P5.1 Admin foundation.
--
-- The admin area checks roles on the server for every request and every action, and RLS
-- (P3.3) checks them again on every row. This adds the one way staff write the audit log:
-- customers cannot, and the actor is always the signed-in user, never a value passed in.

create or replace function public.log_admin_action(
  p_action text,
  p_entity text,
  p_entity_id text default null,
  p_diff jsonb default null
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id bigint;
begin
  if not public.is_staff() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  if p_action !~ '^[a-z_.]{3,64}$' or p_entity !~ '^[a-z_]{3,64}$' then
    raise exception 'invalid_audit_entry' using errcode = 'P0001';
  end if;
  insert into public.audit_logs (actor_id, action, entity, entity_id, diff)
  values ((select auth.uid()), p_action, p_entity, left(p_entity_id, 200), p_diff)
  returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function public.log_admin_action(text, text, text, jsonb) from public, anon;
grant execute on function public.log_admin_action(text, text, text, jsonb) to authenticated;
