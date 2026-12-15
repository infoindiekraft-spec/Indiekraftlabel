-- P5.4 Product photos: the storage bucket, who may write to it, and photo ordering.
--
-- Files live in the public bucket "product-media" under products/<product id>/<random>.<ext>.
-- Staff upload straight from the browser with their own session (Storage checks the policies
-- below, the size limit and the declared type); the server then reads the file's bytes to
-- confirm it really is an image before it is attached to a product (product_images row).
-- A file that is never attached is invisible to the store.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-media', 'product-media', true, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Paths are products/<uuid>/<name> or campaigns/<name> (homepage and collection photos, P5.5/P5.7).
create policy "product-media: staff upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'product-media' and (select public.is_staff())
    and (name ~ '^products/[0-9a-f-]{36}/[A-Za-z0-9_-]{8,64}\.(jpg|png|webp|avif)$'
         or name ~ '^campaigns/[A-Za-z0-9_-]{8,64}\.(jpg|png|webp|avif)$')
  );
create policy "product-media: staff read" on storage.objects
  for select to authenticated
  using (bucket_id = 'product-media' and (select public.is_staff()));
create policy "product-media: staff update" on storage.objects
  for update to authenticated
  using (bucket_id = 'product-media' and (select public.is_staff()));
create policy "product-media: staff delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'product-media' and (select public.is_staff()));

-- Photo changes join the audit trail.
create or replace function public.audit_product_image_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_keys text[] := array['storage_path', 'alt', 'colour', 'is_primary'];
  v_diff jsonb;
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
begin
  if (select auth.uid()) is null or not public.is_staff() then
    return coalesce(new, old);
  end if;
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(o.key, jsonb_build_array(o.value, n.value)) into v_diff
      from jsonb_each(v_old) o join jsonb_each(v_new) n using (key)
     where o.key = any (v_keys) and o.value is distinct from n.value;
    if v_diff is null then
      return new;
    end if;
  else
    select jsonb_object_agg(e.key, e.value) into v_diff
      from jsonb_each(coalesce(v_new, v_old)) e where e.key = any (v_keys || array['product_id']);
  end if;
  insert into public.audit_logs (actor_id, action, entity, entity_id, diff)
  values ((select auth.uid()), 'image.' || lower(tg_op), 'image', coalesce(v_new, v_old) ->> 'id', v_diff);
  return coalesce(new, old);
end;
$$;
revoke execute on function public.audit_product_image_change() from public, anon, authenticated;
create trigger product_images_audit after insert or update or delete on public.product_images
  for each row execute function public.audit_product_image_change();

-- Puts a product's photos in the given order (every photo of the product, once). The first
-- photo stays primary only if it already was; use admin_set_primary_image to choose.
-- Raises P0001: forbidden, order_mismatch.
create or replace function public.admin_reorder_product_images(p_product_id uuid, p_image_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not public.is_staff() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  if (select array_agg(id order by id) from public.product_images where product_id = p_product_id)
     is distinct from (select array_agg(x order by x) from unnest(p_image_ids) x) then
    raise exception 'order_mismatch' using errcode = 'P0001';
  end if;
  update public.product_images i
     set sort_order = o.ord - 1
    from unnest(p_image_ids) with ordinality as o(id, ord)
   where i.id = o.id and i.sort_order is distinct from o.ord - 1;
end;
$$;
revoke execute on function public.admin_reorder_product_images(uuid, uuid[]) from public, anon;
grant execute on function public.admin_reorder_product_images(uuid, uuid[]) to authenticated;

-- Makes one photo the product's main photo (shown first in the store). Raises P0001:
-- forbidden, not_found.
create or replace function public.admin_set_primary_image(p_image_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_product uuid;
begin
  if not public.is_staff() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  select product_id into v_product from public.product_images where id = p_image_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  update public.product_images set is_primary = false where product_id = v_product and is_primary and id <> p_image_id;
  update public.product_images set is_primary = true where id = p_image_id and not is_primary;
end;
$$;
revoke execute on function public.admin_set_primary_image(uuid) from public, anon;
grant execute on function public.admin_set_primary_image(uuid) to authenticated;
