-- P4.1 Server-side cart helpers. Called only by trusted server code with the service role,
-- which identifies the cart (signed-in user id or hashed guest token) before calling.

-- Adds quantity to a line atomically, capped at 10 per line.
create or replace function public.cart_add_item(p_cart_id uuid, p_variant_id uuid, p_quantity int)
returns int
language sql
security definer
set search_path = ''
as $$
  insert into public.cart_items as ci (cart_id, variant_id, quantity)
  values (p_cart_id, p_variant_id, least(greatest(p_quantity, 1), 10))
  on conflict (cart_id, variant_id)
  do update set quantity = least(ci.quantity + excluded.quantity, 10)
  returning quantity;
$$;

-- Moves a guest cart's lines into a user's cart (quantities summed, capped) and deletes it.
create or replace function public.merge_carts(p_from uuid, p_to uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.cart_items as ci (cart_id, variant_id, quantity)
  select p_to, variant_id, quantity from public.cart_items where cart_id = p_from
  on conflict (cart_id, variant_id)
  do update set quantity = least(ci.quantity + excluded.quantity, 10);
  update public.carts c set coupon_code = coalesce(c.coupon_code, f.coupon_code)
  from public.carts f where c.id = p_to and f.id = p_from;
  delete from public.carts where id = p_from and p_from <> p_to;
$$;

-- Everything needed to show and price cart lines, for active products only.
-- Variants of drafts/archived products, inactive variants and unknown ids are simply absent.
create or replace function public.cart_variant_details(p_variant_ids uuid[])
returns table (
  variant_id uuid,
  product_id uuid,
  product_slug text,
  product_name text,
  size text,
  colour text,
  unit_price_paise bigint,
  mrp_paise bigint,
  available int,
  image_path text,
  image_alt text,
  is_sample boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select v.id, p.id, p.slug, p.name, v.size, v.colour,
         coalesce(v.price_override_paise, p.price_paise),
         p.mrp_paise,
         greatest(i.on_hand - i.reserved, 0),
         img.storage_path, img.alt,
         p.is_sample
  from public.product_variants v
  join public.products p on p.id = v.product_id
  join public.inventory i on i.variant_id = v.id
  left join lateral (
    select pi.storage_path, pi.alt from public.product_images pi
    where pi.product_id = p.id and pi.kind = 'image'
    order by (pi.colour = v.colour) desc nulls last, pi.is_primary desc, pi.sort_order
    limit 1
  ) img on true
  where v.id = any (p_variant_ids) and v.is_active and p.status = 'active';
$$;

-- Removes guest carts untouched for p_days (run on a schedule, P8).
create or replace function public.purge_stale_guest_carts(p_days int default 30)
returns int
language sql
security definer
set search_path = ''
as $$
  with gone as (
    delete from public.carts
    where user_id is null and updated_at < now() - make_interval(days => p_days)
    returning 1
  )
  select count(*)::int from gone;
$$;

-- Touch the cart whenever its items change, so staleness is measured from the last edit.
create or replace function public.touch_cart()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.carts set updated_at = now() where id = coalesce(new.cart_id, old.cart_id);
  return null;
end;
$$;
create trigger cart_items_touch_cart after insert or update or delete on public.cart_items
  for each row execute function public.touch_cart();

revoke execute on function public.cart_add_item(uuid, uuid, int) from public, anon, authenticated;
revoke execute on function public.merge_carts(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.cart_variant_details(uuid[]) from public, anon, authenticated;
revoke execute on function public.purge_stale_guest_carts(int) from public, anon, authenticated;
revoke execute on function public.touch_cart() from public, anon, authenticated;
grant execute on function public.cart_add_item(uuid, uuid, int) to service_role;
grant execute on function public.merge_carts(uuid, uuid) to service_role;
grant execute on function public.cart_variant_details(uuid[]) to service_role;
grant execute on function public.purge_stale_guest_carts(int) to service_role;
