-- P5.7 Content management, store settings, team roles and the audit log viewer.
--
--   1. site_content: size limit; changes by staff are logged (content.create/update/delete, the
--      changed top-level fields of `data` as [old, new]).
--   2. store_settings: changes are logged (settings.update, changed columns as [old, new]).
--   3. user_roles: grants and removals are logged (role.grant / role.revoke).
--   4. admin_team / admin_set_role: admins see the team and give or take roles by email.
--      An admin cannot remove their own admin role, and the last admin cannot be removed.
--   5. admin_audit_log: admins read the log with the actor's email, filtered, searched and paged.

alter table public.site_content
  add constraint site_content_data_size check (octet_length(data::text) <= 100000);

-- Content ----------------------------------------------------------------------
create or replace function public.audit_site_content()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_diff jsonb;
  v_action text;
begin
  if (select auth.uid()) is null or not public.is_staff() then
    return coalesce(new, old);
  end if;
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(k, jsonb_build_array(old.data -> k, new.data -> k))
      into v_diff
      from (select jsonb_object_keys(old.data) as k union select jsonb_object_keys(new.data)) keys
     where old.data -> k is distinct from new.data -> k;
    if old.is_published is distinct from new.is_published then
      v_diff := coalesce(v_diff, '{}'::jsonb) || jsonb_build_object('is_published', jsonb_build_array(old.is_published, new.is_published));
    end if;
    if v_diff is null then
      return new;
    end if;
    v_action := 'content.update';
  elsif tg_op = 'INSERT' then
    v_diff := new.data;
    v_action := 'content.create';
  else
    v_diff := old.data;
    v_action := 'content.delete';
  end if;
  insert into public.audit_logs (actor_id, action, entity, entity_id, diff)
  values ((select auth.uid()), v_action, 'content', coalesce(new.key, old.key), v_diff);
  return coalesce(new, old);
end;
$$;
revoke execute on function public.audit_site_content() from public, anon, authenticated;

create trigger site_content_audit after insert or update or delete on public.site_content
  for each row execute function public.audit_site_content();

-- Settings ---------------------------------------------------------------------
create or replace function public.audit_store_settings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_diff jsonb;
begin
  if (select auth.uid()) is null or not public.is_staff() then
    return new;
  end if;
  select jsonb_object_agg(o.key, jsonb_build_array(o.value, n.value))
    into v_diff
    from jsonb_each(to_jsonb(old)) o join jsonb_each(to_jsonb(new)) n using (key)
   where o.key not in ('id', 'updated_at') and o.value is distinct from n.value;
  if v_diff is not null then
    insert into public.audit_logs (actor_id, action, entity, entity_id, diff)
    values ((select auth.uid()), 'settings.update', 'settings', 'store', v_diff);
  end if;
  return new;
end;
$$;
revoke execute on function public.audit_store_settings() from public, anon, authenticated;

create trigger store_settings_audit after update on public.store_settings
  for each row execute function public.audit_store_settings();

-- Roles ------------------------------------------------------------------------
-- Logged whoever makes the change (an admin in the app, or the service role from
-- `npm run admin:grant`, whose actor is then empty).
create or replace function public.audit_user_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.user_roles := coalesce(new, old);
begin
  insert into public.audit_logs (actor_id, action, entity, entity_id, diff)
  values (
    (select auth.uid()),
    case when tg_op = 'INSERT' then 'role.grant' else 'role.revoke' end,
    'user',
    v_row.user_id::text,
    jsonb_build_object('role', v_row.role, 'email', (select u.email from auth.users u where u.id = v_row.user_id))
  );
  return v_row;
end;
$$;
revoke execute on function public.audit_user_role() from public, anon, authenticated;

create trigger user_roles_audit after insert or delete on public.user_roles
  for each row execute function public.audit_user_role();

-- Everyone with a role, for admins.
create or replace function public.admin_team()
returns table (user_id uuid, email text, full_name text, roles text[], last_sign_in_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  return query
    select u.id, u.email::text, p.full_name, array_agg(r.role::text order by r.role::text), u.last_sign_in_at
      from public.user_roles r
      join auth.users u on u.id = r.user_id
      left join public.profiles p on p.id = u.id
     group by u.id, u.email, p.full_name, u.last_sign_in_at
     order by u.email;
end;
$$;
revoke execute on function public.admin_team() from public, anon;
grant execute on function public.admin_team() to authenticated;

-- Gives (p_grant) or takes away a role from the account with this email. Admins only.
-- Raises P0001: forbidden, not_found (no account with that email), own_admin (an admin
-- removing their own admin role), last_admin (would leave no admin).
create or replace function public.admin_set_role(p_email text, p_role public.app_role, p_grant boolean)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  select u.id into v_user from auth.users u where lower(u.email) = lower(btrim(p_email)) limit 1;
  if v_user is null then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if p_grant then
    insert into public.user_roles (user_id, role) values (v_user, p_role) on conflict do nothing;
  else
    if p_role = 'admin' and v_user = (select auth.uid()) then
      raise exception 'own_admin' using errcode = 'P0001';
    end if;
    if p_role = 'admin' and (select count(*) from public.user_roles where role = 'admin' and user_id <> v_user) = 0 then
      raise exception 'last_admin' using errcode = 'P0001';
    end if;
    delete from public.user_roles where user_id = v_user and role = p_role;
  end if;
  return v_user;
end;
$$;
revoke execute on function public.admin_set_role(text, public.app_role, boolean) from public, anon;
grant execute on function public.admin_set_role(text, public.app_role, boolean) to authenticated;

-- Audit log -----------------------------------------------------------------------
-- Newest first. p_entity narrows to one kind (product, order, content, ...); p_search matches
-- the action, the entity id, the actor's email or the details. Admins only.
create or replace function public.admin_audit_log(
  p_entity text default null,
  p_search text default null,
  p_limit int default 50,
  p_offset int default 0
)
returns table (
  id bigint, created_at timestamptz, action text, entity text, entity_id text, diff jsonb,
  actor_id uuid, actor_email text, total bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_term text := nullif(lower(btrim(coalesce(p_search, ''))), '');
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  return query
    select a.id, a.created_at, a.action, a.entity, a.entity_id, a.diff, a.actor_id, u.email::text,
           count(*) over ()
      from public.audit_logs a
      left join auth.users u on u.id = a.actor_id
     where (p_entity is null or a.entity = p_entity)
       and (v_term is null
            or position(v_term in lower(a.action)) > 0
            or position(v_term in lower(coalesce(a.entity_id, ''))) > 0
            or position(v_term in lower(coalesce(u.email::text, ''))) > 0
            or position(v_term in lower(coalesce(a.diff::text, ''))) > 0)
     order by a.id desc
     limit least(greatest(coalesce(p_limit, 50), 1), 200)
    offset greatest(coalesce(p_offset, 0), 0);
end;
$$;
revoke execute on function public.admin_audit_log(text, text, int, int) from public, anon;
grant execute on function public.admin_audit_log(text, text, int, int) to authenticated;
