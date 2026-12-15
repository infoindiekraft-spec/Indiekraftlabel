-- P5.4 Product photos: who may store files where, photo order, main photo and the audit trail.
begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

insert into auth.users (id, email, aud, role) values
  ('f4000000-0000-0000-0000-000000000001', 'media-customer@example.com', 'authenticated', 'authenticated'),
  ('f4000000-0000-0000-0000-000000000002', 'media-staff@example.com', 'authenticated', 'authenticated');
insert into public.user_roles (user_id, role) values ('f4000000-0000-0000-0000-000000000002', 'staff');
insert into public.products (id, name, slug, sku) values ('f5000000-0000-0000-0000-000000000001', 'Media Shirt', 'media-shirt', 'MED-SH');

create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  set local role authenticated;
end $$;
grant execute on function pg_temp.act_as(uuid) to authenticated;
create function pg_temp.audits(p_entity_id text) returns text[] language sql security definer as $$
  select coalesce(array_agg(action order by id), '{}') from public.audit_logs where entity_id = p_entity_id
$$;
grant execute on function pg_temp.audits(text) to authenticated;
create function pg_temp.photo_order() returns text language sql security definer as $$
  select string_agg(alt || case when is_primary then '*' else '' end, ',' order by sort_order)
    from public.product_images where product_id = 'f5000000-0000-0000-0000-000000000001'
$$;
grant execute on function pg_temp.photo_order() to authenticated;

select is((select public and file_size_limit = 10485760 from storage.buckets where id = 'product-media'), true,
  'the photo bucket is public and capped at 10 MB');
select is((select allowed_mime_types from storage.buckets where id = 'product-media'),
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif'], 'the bucket takes JPG, PNG, WebP and AVIF only');

-- Customers cannot store files.
select pg_temp.act_as('f4000000-0000-0000-0000-000000000001');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('product-media', 'products/f5000000-0000-0000-0000-000000000001/abcdefgh12.jpg') $$,
  '42501', null, 'a customer cannot upload a photo');
reset role;

-- Staff can, but only under the expected paths.
select pg_temp.act_as('f4000000-0000-0000-0000-000000000002');
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('product-media', 'products/f5000000-0000-0000-0000-000000000001/abcdefgh12.jpg') $$,
  'staff can upload a product photo');
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('product-media', 'campaigns/summer-hero-01.webp') $$,
  'staff can upload a campaign photo');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('product-media', 'products/f5000000-0000-0000-0000-000000000001/../x.jpg') $$,
  '42501', null, 'odd paths are refused');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('product-media', 'products/f5000000-0000-0000-0000-000000000001/abcdefgh12.svg') $$,
  '42501', null, 'other file types are refused');
select is((select count(*)::int from storage.objects where bucket_id = 'product-media' and name like 'products/f5000000%'), 1,
  'staff can list the stored photos');

-- Photos, in order; the main photo is the first after arranging.
insert into public.product_images (id, product_id, storage_path, alt, sort_order, is_primary) values
  ('f6000000-0000-0000-0000-000000000001', 'f5000000-0000-0000-0000-000000000001', 'products/f5000000-0000-0000-0000-000000000001/a1234567.jpg', 'a', 0, true),
  ('f6000000-0000-0000-0000-000000000002', 'f5000000-0000-0000-0000-000000000001', 'products/f5000000-0000-0000-0000-000000000001/b1234567.jpg', 'b', 1, false),
  ('f6000000-0000-0000-0000-000000000003', 'f5000000-0000-0000-0000-000000000001', 'products/f5000000-0000-0000-0000-000000000001/c1234567.jpg', 'c', 2, false);
select is(pg_temp.audits('f6000000-0000-0000-0000-000000000002'), array['image.insert'], 'adding a photo is logged');

select lives_ok($$ select public.admin_reorder_product_images('f5000000-0000-0000-0000-000000000001',
  array['f6000000-0000-0000-0000-000000000003', 'f6000000-0000-0000-0000-000000000001', 'f6000000-0000-0000-0000-000000000002']::uuid[]) $$,
  'staff can reorder photos');
select is(pg_temp.photo_order(), 'c,a*,b', 'the new order is saved');
select throws_ok($$ select public.admin_reorder_product_images('f5000000-0000-0000-0000-000000000001',
  array['f6000000-0000-0000-0000-000000000003', 'f6000000-0000-0000-0000-000000000001']::uuid[]) $$,
  'P0001', 'order_mismatch', 'an order that leaves a photo out is refused');

select public.admin_set_primary_image('f6000000-0000-0000-0000-000000000003');
select is(pg_temp.photo_order(), 'c*,a,b', 'one main photo at a time');
select is(pg_temp.audits('f6000000-0000-0000-0000-000000000003'), array['image.insert', 'image.update'],
  'choosing the main photo is logged (order changes alone are not)');
reset role;

-- Customers cannot rearrange photos.
select pg_temp.act_as('f4000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.admin_set_primary_image('f6000000-0000-0000-0000-000000000002') $$,
  'P0001', 'forbidden', 'a customer cannot choose the main photo');
select throws_ok($$ select public.admin_reorder_product_images('f5000000-0000-0000-0000-000000000001',
  array['f6000000-0000-0000-0000-000000000001', 'f6000000-0000-0000-0000-000000000002', 'f6000000-0000-0000-0000-000000000003']::uuid[]) $$,
  'P0001', 'forbidden', 'a customer cannot reorder photos');
reset role;

select * from finish();
rollback;
