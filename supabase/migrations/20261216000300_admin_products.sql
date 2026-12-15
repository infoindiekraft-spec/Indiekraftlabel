-- P5.3 Products in the admin: audit trail and publishing rules.
--
-- Staff edit products, variants and stock as themselves (RLS "staff manage" policies). Two
-- things are added here so they hold whatever path a change takes:
--   1. Triggers record every staff change to products, variants and stock in audit_logs
--      (only the fields that changed). Changes made by checkout and payments run without a
--      staff session and are not logged here; orders keep their own history.
--   2. admin_set_product_status enforces what a product needs before it goes on sale.

create or replace function public.audit_catalogue_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_keys text[];
  v_entity text;
  v_id text;
  v_action text;
  v_diff jsonb;
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
begin
  if (select auth.uid()) is null or not public.is_staff() then
    return coalesce(new, old);
  end if;

  case tg_table_name
    when 'products' then
      v_entity := 'product';
      v_keys := array['name', 'slug', 'sku', 'status', 'price_paise', 'mrp_paise', 'category_id', 'is_featured',
                      'is_new_arrival', 'is_best_seller', 'description', 'material', 'care', 'tags', 'seo_title', 'seo_description'];
    when 'product_variants' then
      v_entity := 'variant';
      v_keys := array['sku', 'size', 'colour', 'colour_hex', 'price_override_paise', 'is_active', 'product_id'];
    when 'inventory' then
      v_entity := 'inventory';
      v_keys := array['on_hand', 'low_stock_threshold'];
  end case;

  v_id := coalesce(v_new, v_old) ->> case when tg_table_name = 'inventory' then 'variant_id' else 'id' end;

  if tg_op = 'UPDATE' then
    select jsonb_object_agg(o.key, jsonb_build_array(o.value, n.value))
      into v_diff
      from jsonb_each(v_old) o join jsonb_each(v_new) n using (key)
     where o.key = any (v_keys) and o.value is distinct from n.value;
    if v_diff is null then
      return new;
    end if;
    v_action := v_entity || case when tg_table_name = 'inventory' then '.adjust' else '.update' end;
  else
    select jsonb_object_agg(e.key, e.value) into v_diff
      from jsonb_each(coalesce(v_new, v_old)) e
     where e.key = any (v_keys);
    v_action := v_entity || case when tg_op = 'INSERT' then '.create' else '.delete' end;
  end if;

  insert into public.audit_logs (actor_id, action, entity, entity_id, diff)
  values ((select auth.uid()), v_action, v_entity, v_id, v_diff);
  return coalesce(new, old);
end;
$$;
revoke execute on function public.audit_catalogue_change() from public, anon, authenticated;

create trigger products_audit after insert or update or delete on public.products
  for each row execute function public.audit_catalogue_change();
create trigger product_variants_audit after insert or update or delete on public.product_variants
  for each row execute function public.audit_catalogue_change();
create trigger inventory_audit after update on public.inventory
  for each row execute function public.audit_catalogue_change();

-- Moves a product between draft, active (on sale) and archived. Runs as the caller, so RLS
-- applies too. Raises P0001: forbidden, not_found, no_price, no_variants.
create or replace function public.admin_set_product_status(p_product_id uuid, p_status public.product_status)
returns public.product_status
language plpgsql
security invoker
set search_path = ''
as $$
declare
  p record;
begin
  if not public.is_staff() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  select id, status, price_paise into p from public.products where id = p_product_id for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if p_status = 'active' then
    if p.price_paise is null then
      raise exception 'no_price' using errcode = 'P0001';
    end if;
    if not exists (select 1 from public.product_variants v where v.product_id = p_product_id and v.is_active) then
      raise exception 'no_variants' using errcode = 'P0001';
    end if;
  end if;
  if p.status is distinct from p_status then
    update public.products set status = p_status where id = p_product_id;
  end if;
  return p_status;
end;
$$;
revoke execute on function public.admin_set_product_status(uuid, public.product_status) from public, anon;
grant execute on function public.admin_set_product_status(uuid, public.product_status) to authenticated;

-- An active product must keep at least one active variant: switching off or deleting the last
-- one is refused while it is on sale.
create or replace function public.keep_active_product_sellable()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_product uuid := coalesce(new.product_id, old.product_id);
begin
  if exists (select 1 from public.products p where p.id = v_product and p.status = 'active')
     and not exists (select 1 from public.product_variants v where v.product_id = v_product and v.is_active) then
    raise exception 'last_active_variant' using errcode = 'P0001';
  end if;
  return null;
end;
$$;
create constraint trigger product_variants_keep_sellable
  after update of is_active or delete on public.product_variants
  deferrable initially deferred
  for each row execute function public.keep_active_product_sellable();
