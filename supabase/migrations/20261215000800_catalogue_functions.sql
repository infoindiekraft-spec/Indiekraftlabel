-- P3.6 Storefront catalogue queries. security definer so they can read stock for the
-- in-stock filter and "recommended" sort, but every function only ever returns
-- active products, active variants and visible collections/categories.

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
    case when p_sort not in ('newest', 'price-asc', 'price-desc', 'best-selling') then b.is_featured end desc,
    case when p_sort not in ('newest', 'price-asc', 'price-desc', 'best-selling') then b.in_stock end desc,
    case when p_sort not in ('newest', 'price-asc', 'price-desc', 'best-selling') then b.sales_count end desc,
    b.listed_at desc,
    b.id
  limit least(greatest(p_limit, 1), 48)
  offset greatest(p_offset, 0);
$$;

create or replace function public.catalogue_facets(p_collection text default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with scope as (
    select p.* from public.products p
    where p.status = 'active'
      and (p_collection is null or exists (
        select 1 from public.collection_products cp
        join public.collections col on col.id = cp.collection_id
        where cp.product_id = p.id and col.slug = p_collection and col.is_visible))
  ),
  variants as (
    select v.size, v.colour, v.colour_hex
    from public.product_variants v join scope s on s.id = v.product_id
    where v.is_active
  )
  select jsonb_build_object(
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object('slug', c.slug, 'name', c.name) order by c.sort_order, c.name)
      from public.categories c
      where c.is_visible and exists (select 1 from scope s where s.category_id = c.id)), '[]'::jsonb),
    'sizes', coalesce((select jsonb_agg(distinct size) from variants), '[]'::jsonb),
    'colours', coalesce((
      select jsonb_agg(jsonb_build_object('name', colour, 'hex', hex) order by colour)
      from (select colour, max(colour_hex) as hex from variants group by colour) x), '[]'::jsonb),
    'priceRange', (
      select case when count(price_paise) = 0 then null
             else jsonb_build_object('min', min(price_paise), 'max', max(price_paise)) end
      from scope)
  );
$$;

create or replace function public.related_products(p_product_id uuid, p_limit int default 4)
returns table (id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  with target as (
    select p.id, p.category_id, p.tags,
           array(select cp.collection_id from public.collection_products cp where cp.product_id = p.id) as collections
    from public.products p where p.id = p_product_id and p.status = 'active'
  )
  select p.id
  from public.products p, target t
  where p.status = 'active' and p.id <> t.id
  order by
    (case when p.category_id is not distinct from t.category_id then 2 else 0 end)
    + (select count(*) from public.collection_products cp where cp.product_id = p.id and cp.collection_id = any (t.collections))
    + cardinality(array(select unnest(p.tags) intersect select unnest(t.tags))) desc,
    p.sales_count desc,
    p.id
  limit least(greatest(p_limit, 1), 12);
$$;

grant execute on function public.search_products(text, text[], text[], text[], bigint, bigint, boolean, text, text, text, int, int) to anon, authenticated, service_role;
grant execute on function public.catalogue_facets(text) to anon, authenticated, service_role;
grant execute on function public.related_products(uuid, int) to anon, authenticated, service_role;
