-- P3.2 Catalogue: categories, products, media, variants, inventory, collections.

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  parent_id uuid references public.categories (id) on delete set null,
  description text,
  image_path text,
  sort_order int not null default 0,
  is_visible boolean not null default true,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (parent_id is null or parent_id <> id)
);
alter table public.categories enable row level security;
create index categories_parent_id_idx on public.categories (parent_id);
create trigger categories_updated_at before update on public.categories
  for each row execute function public.set_updated_at();

-- Immutable wrapper so tags can feed a generated tsvector column.
create or replace function public.immutable_array_to_string(arr text[], sep text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$ select array_to_string(arr, sep) $$;

create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 160),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  sku text not null unique check (char_length(sku) between 1 and 64),
  description text not null default '',
  category_id uuid references public.categories (id) on delete set null,
  material text,
  care text,
  tags text[] not null default '{}',
  mrp_paise bigint check (mrp_paise is null or mrp_paise >= 0),
  price_paise bigint check (price_paise is null or price_paise >= 0),
  is_featured boolean not null default false,
  is_new_arrival boolean not null default false,
  is_best_seller boolean not null default false,
  sales_count int not null default 0 check (sales_count >= 0),
  status public.product_status not null default 'draft',
  seo_title text check (char_length(seo_title) <= 70),
  seo_description text check (char_length(seo_description) <= 170),
  is_sample boolean not null default false,
  published_at timestamptz,
  search_vector tsvector generated always as (
    setweight(to_tsvector('english', coalesce(name, '')), 'A') ||
    setweight(to_tsvector('english', public.immutable_array_to_string(tags, ' ')), 'B') ||
    setweight(to_tsvector('english', coalesce(material, '')), 'C') ||
    setweight(to_tsvector('english', coalesce(description, '')), 'D')
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A product cannot be sold without a price; MRP, when set, is never below the price.
  constraint products_active_needs_price check (status <> 'active' or price_paise is not null),
  constraint products_mrp_not_below_price check (mrp_paise is null or price_paise is null or mrp_paise >= price_paise)
);
alter table public.products enable row level security;
create index products_category_id_idx on public.products (category_id);
create index products_status_idx on public.products (status);
create index products_price_idx on public.products (price_paise) where status = 'active';
create index products_created_at_idx on public.products (created_at desc);
create index products_search_idx on public.products using gin (search_vector);
create index products_name_trgm_idx on public.products using gin (name extensions.gin_trgm_ops);
create index products_tags_idx on public.products using gin (tags);
create trigger products_updated_at before update on public.products
  for each row execute function public.set_updated_at();

create or replace function public.set_published_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'active' and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end;
$$;
create trigger products_published_at before insert or update of status on public.products
  for each row execute function public.set_published_at();

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  storage_path text not null,
  alt text not null default '',
  kind public.media_kind not null default 'image',
  colour text,
  width int check (width is null or width > 0),
  height int check (height is null or height > 0),
  sort_order int not null default 0,
  is_primary boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.product_images enable row level security;
create index product_images_product_idx on public.product_images (product_id, sort_order);
create unique index product_images_one_primary on public.product_images (product_id) where is_primary;

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  sku text not null unique check (char_length(sku) between 1 and 64),
  size text not null check (char_length(size) between 1 and 20),
  colour text not null check (char_length(colour) between 1 and 40),
  colour_hex text check (colour_hex is null or colour_hex ~ '^#[0-9A-Fa-f]{6}$'),
  price_override_paise bigint check (price_override_paise is null or price_override_paise >= 0),
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, size, colour)
);
alter table public.product_variants enable row level security;
create index product_variants_product_idx on public.product_variants (product_id);
create index product_variants_size_idx on public.product_variants (size);
create index product_variants_colour_idx on public.product_variants (colour);
create trigger product_variants_updated_at before update on public.product_variants
  for each row execute function public.set_updated_at();

create table public.inventory (
  variant_id uuid primary key references public.product_variants (id) on delete cascade,
  on_hand int not null default 0 check (on_hand >= 0),
  reserved int not null default 0 check (reserved >= 0),
  low_stock_threshold int not null default 3 check (low_stock_threshold >= 0),
  updated_at timestamptz not null default now(),
  constraint inventory_reserved_within_on_hand check (reserved <= on_hand)
);
alter table public.inventory enable row level security;
create trigger inventory_updated_at before update on public.inventory
  for each row execute function public.set_updated_at();

-- Every variant gets an inventory row (zero stock until set).
create or replace function public.create_variant_inventory()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.inventory (variant_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;
revoke execute on function public.create_variant_inventory() from public, anon, authenticated;
create trigger product_variants_inventory after insert on public.product_variants
  for each row execute function public.create_variant_inventory();

create table public.collections (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and slug <> 'all'),
  description text not null default '',
  banner_path text,
  is_visible boolean not null default true,
  sort_order int not null default 0,
  seo_title text check (char_length(seo_title) <= 70),
  seo_description text check (char_length(seo_description) <= 170),
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.collections enable row level security;
create trigger collections_updated_at before update on public.collections
  for each row execute function public.set_updated_at();

create table public.collection_products (
  collection_id uuid not null references public.collections (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  primary key (collection_id, product_id)
);
alter table public.collection_products enable row level security;
create index collection_products_product_idx on public.collection_products (product_id);

-- Public storefront view of sellable stock: on_hand minus reserved, never negative.
create view public.variant_availability
with (security_invoker = true) as
select v.id as variant_id,
       v.product_id,
       greatest(i.on_hand - i.reserved, 0) as available
from public.product_variants v
join public.inventory i on i.variant_id = v.id;
