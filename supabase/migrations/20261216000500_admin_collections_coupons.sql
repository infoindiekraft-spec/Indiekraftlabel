-- P5.5 Collections, stock and coupons in the admin.
--
-- Staff manage collections and stock as themselves (RLS "staff manage" policies); coupons are
-- admin-only to change (RLS "coupons: admin manage"), staff can read them. This migration adds:
--   1. Audit rows for staff changes to collections and coupons (the catalogue audit trigger
--      learns two more tables).
--   2. admin_arrange_collection: sets which products a collection holds and in what order,
--      in one step, logged as one action.
--   3. The store's "recommended" order inside a collection follows that order (in-stock first).
--   4. admin_inventory: every size with on hand, held and available stock, filterable.
--   5. admin_coupon_usage: how many times each coupon has been used (orders not cancelled or
--      failed, the same rule checkout applies).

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
    when 'collections' then
      v_entity := 'collection';
      v_keys := array['name', 'slug', 'description', 'banner_path', 'is_visible', 'sort_order', 'seo_title', 'seo_description'];
    when 'coupons' then
      v_entity := 'coupon';
      v_keys := array['code', 'description', 'discount_type', 'value', 'max_discount_paise', 'min_cart_paise', 'starts_at',
                      'expires_at', 'usage_limit_total', 'usage_limit_per_customer', 'is_active'];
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

create trigger collections_audit after insert or update or delete on public.collections
  for each row execute function public.audit_catalogue_change();
create trigger coupons_audit after insert or update or delete on public.coupons
  for each row execute function public.audit_catalogue_change();

-- Makes p_product_ids (in that order) the collection's products: missing ones are added,
-- others removed, positions updated. Logged as collection.products with what was added and
-- removed. Runs as the caller (RLS applies). Raises P0001: forbidden, not_found, unknown_product.
create or replace function public.admin_arrange_collection(p_collection_id uuid, p_product_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_ids uuid[] := coalesce(p_product_ids, '{}');
  v_added uuid[];
  v_removed uuid[];
begin
  if not public.is_staff() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.collections where id = p_collection_id) then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if cardinality(v_ids) <> (select count(distinct x) from unnest(v_ids) x)
     or exists (select 1 from unnest(v_ids) x where not exists (select 1 from public.products p where p.id = x)) then
    raise exception 'unknown_product' using errcode = 'P0001';
  end if;

  select coalesce(array_agg(x), '{}') into v_added from unnest(v_ids) x
   where not exists (select 1 from public.collection_products cp where cp.collection_id = p_collection_id and cp.product_id = x);
  select coalesce(array_agg(cp.product_id), '{}') into v_removed from public.collection_products cp
   where cp.collection_id = p_collection_id and cp.product_id <> all (v_ids);

  delete from public.collection_products where collection_id = p_collection_id and product_id = any (v_removed);
  insert into public.collection_products (collection_id, product_id, sort_order)
  select p_collection_id, o.id, o.ord - 1 from unnest(v_ids) with ordinality as o(id, ord)
  on conflict (collection_id, product_id) do update set sort_order = excluded.sort_order
    where public.collection_products.sort_order is distinct from excluded.sort_order;

  if cardinality(v_added) > 0 or cardinality(v_removed) > 0 then
    perform public.log_admin_action('collection.products', 'collection', p_collection_id::text,
      jsonb_build_object('added', to_jsonb(v_added), 'removed', to_jsonb(v_removed)));
  end if;
end;
$$;
revoke execute on function public.admin_arrange_collection(uuid, uuid[]) from public, anon;
grant execute on function public.admin_arrange_collection(uuid, uuid[]) to authenticated;

-- Uses per coupon (orders not cancelled or failed). Staff only.
create or replace function public.admin_coupon_usage()
returns table (coupon_id uuid, uses bigint, discount_paise bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_staff() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  return query
    select r.coupon_id, count(*), coalesce(sum(r.discount_paise), 0)::bigint
      from public.coupon_redemptions r
      join public.orders o on o.id = r.order_id
     where o.status not in ('payment_failed', 'cancelled')
     group by r.coupon_id;
end;
$$;
revoke execute on function public.admin_coupon_usage() from public, anon;
grant execute on function public.admin_coupon_usage() to authenticated;

-- Same as P3.6, plus the collection position in the "recommended" order.
create or replace function public.search_products(
  p_collection text default null,
  p_categories text[] default null,
  p_sizes text[] default null,
  p_colours text[] default null,
  p_min_price bigint default null,
  p_max_price bigint default null,
  p_in_stock_only boolean default false,
  p_search text default null,
  p_flag text default null,
  p_sort text default 'recommended',
  p_limit int default 12,
  p_offset int default 0
)
returns table (id uuid, total bigint)
language sql
stable
security definer
set search_path = ''
as $$
  with terms as (
    select coalesce(array_remove(regexp_split_to_array(lower(btrim(coalesce(p_search, ''))), '\s+'), ''), '{}') as list
  ),
  base as (
    select
      p.id,
      p.price_paise,
      p.sales_count,
      p.is_featured,
      coalesce(p.published_at, p.created_at) as listed_at,
      (select min(cp.sort_order) from public.collection_products cp
         join public.collections col on col.id = cp.collection_id
        where cp.product_id = p.id and col.slug = p_collection) as position,
      exists (
        select 1 from public.product_variants v
        join public.inventory i on i.variant_id = v.id
        where v.product_id = p.id and v.is_active and i.on_hand - i.reserved > 0
      ) as in_stock
    from public.products p
    left join public.categories c on c.id = p.category_id and c.is_visible
    cross join terms
    where p.status = 'active'
      and (p_collection is null or exists (
        select 1 from public.collection_products cp
        join public.collections col on col.id = cp.collection_id
        where cp.product_id = p.id and col.slug = p_collection and col.is_visible))
      and (coalesce(cardinality(p_categories), 0) = 0 or c.slug = any (p_categories))
      and (p_flag is null
        or (p_flag = 'featured' and p.is_featured)
        or (p_flag = 'new' and p.is_new_arrival)
        or (p_flag = 'best' and p.is_best_seller))
      -- Size, colour and stock must all hold for one variant.
      and ((coalesce(cardinality(p_sizes), 0) = 0 and coalesce(cardinality(p_colours), 0) = 0 and not p_in_stock_only)
        or exists (
          select 1 from public.product_variants v
          join public.inventory i on i.variant_id = v.id
          where v.product_id = p.id and v.is_active
            and (coalesce(cardinality(p_sizes), 0) = 0 or v.size = any (p_sizes))
            and (coalesce(cardinality(p_colours), 0) = 0 or v.colour = any (p_colours))
            and (not p_in_stock_only or i.on_hand - i.reserved > 0)))
      and (p_min_price is null or p.price_paise >= p_min_price)
      and (p_max_price is null or p.price_paise <= p_max_price)
      -- Every search term must appear somewhere in the product's text.
      and not exists (
        select 1 from unnest(terms.list) as t(term)
        where position(t.term in lower(concat_ws(' ',
          p.name, p.description, c.slug, c.name, p.material, array_to_string(p.tags, ' '),
          (select string_agg(distinct v.colour, ' ') from public.product_variants v
           where v.product_id = p.id and v.is_active)))) = 0)
  )
  select b.id, count(*) over () as total
  from base b
  order by
    case when p_sort = 'newest' then b.listed_at end desc nulls last,
    case when p_sort = 'price-asc' then b.price_paise end asc nulls last,
    case when p_sort = 'price-desc' then b.price_paise end desc nulls last,
    case when p_sort = 'best-selling' then b.sales_count end desc nulls last,
    -- In a collection, "recommended" keeps in-stock products first, then the order staff chose.
    case when p_sort not in ('newest', 'price-asc', 'price-desc', 'best-selling') and p_collection is not null then b.in_stock end desc,
    case when p_sort not in ('newest', 'price-asc', 'price-desc', 'best-selling') and p_collection is not null then b.position end asc nulls last,
    case when p_sort not in ('newest', 'price-asc', 'price-desc', 'best-selling') then b.is_featured end desc,
    case when p_sort not in ('newest', 'price-asc', 'price-desc', 'best-selling') then b.in_stock end desc,
    case when p_sort not in ('newest', 'price-asc', 'price-desc', 'best-selling') then b.sales_count end desc,
    b.listed_at desc,
    b.id
  limit least(greatest(p_limit, 1), 48)
  offset greatest(p_offset, 0);
$$;

-- Stock for every size, with what is held for unpaid orders and what can be sold. Filters:
-- 'low' (available at or below the size's alert level but not zero), 'out' (nothing
-- available), anything else = all. Archived products are left out. Runs as the caller (RLS);
-- staff only. Rows come with the total for paging.
create or replace function public.admin_inventory(
  p_search text default null,
  p_filter text default 'all',
  p_limit int default 50,
  p_offset int default 0
)
returns table (
  variant_id uuid, product_id uuid, product_name text, product_status public.product_status,
  sku text, size text, colour text, is_active boolean,
  on_hand int, reserved int, available int, low_stock_threshold int, total bigint
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_term text := nullif(btrim(coalesce(p_search, '')), '');
begin
  if not public.is_staff() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  return query
    with rows as (
      select v.id as variant_id, p.id as product_id, p.name as product_name, p.status as product_status,
             v.sku, v.size, v.colour, v.is_active, i.on_hand, i.reserved,
             greatest(i.on_hand - i.reserved, 0) as available, i.low_stock_threshold,
             p.name as sort_name, v.sort_order
        from public.product_variants v
        join public.products p on p.id = v.product_id
        join public.inventory i on i.variant_id = v.id
       where p.status <> 'archived'
         and (v_term is null
              or position(lower(v_term) in lower(p.name)) > 0
              or position(lower(v_term) in lower(v.sku)) > 0
              or position(lower(v_term) in lower(p.sku)) > 0)
    )
    select r.variant_id, r.product_id, r.product_name, r.product_status, r.sku, r.size, r.colour, r.is_active,
           r.on_hand, r.reserved, r.available, r.low_stock_threshold, count(*) over ()
      from rows r
     where case p_filter
             when 'low' then r.is_active and r.available > 0 and r.available <= r.low_stock_threshold
             when 'out' then r.is_active and r.available = 0
             else true
           end
     order by
       case when p_filter in ('low', 'out') then r.available end asc,
       r.sort_name, r.colour, r.sort_order, r.sku
     limit least(greatest(p_limit, 1), 200)
    offset greatest(p_offset, 0);
end;
$$;
revoke execute on function public.admin_inventory(text, text, int, int) from public, anon;
grant execute on function public.admin_inventory(text, text, int, int) to authenticated;
