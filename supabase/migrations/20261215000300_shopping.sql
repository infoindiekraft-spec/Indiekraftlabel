-- P3.2 Shopping: carts, wishlists, recently viewed.

create table public.carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users (id) on delete cascade,
  -- SHA-256 hex of the guest cart token held in an httpOnly cookie; never the raw token.
  guest_token_hash text unique check (guest_token_hash is null or guest_token_hash ~ '^[0-9a-f]{64}$'),
  coupon_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint carts_has_owner check (user_id is not null or guest_token_hash is not null)
);
alter table public.carts enable row level security;
create index carts_updated_at_idx on public.carts (updated_at) where user_id is null;
create trigger carts_updated_at before update on public.carts
  for each row execute function public.set_updated_at();

create table public.cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references public.carts (id) on delete cascade,
  variant_id uuid not null references public.product_variants (id) on delete cascade,
  quantity int not null check (quantity between 1 and 10),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (cart_id, variant_id)
);
alter table public.cart_items enable row level security;
create index cart_items_variant_idx on public.cart_items (variant_id);
create trigger cart_items_updated_at before update on public.cart_items
  for each row execute function public.set_updated_at();

create table public.wishlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.wishlists enable row level security;

create table public.wishlist_items (
  id uuid primary key default gen_random_uuid(),
  wishlist_id uuid not null references public.wishlists (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (wishlist_id, product_id)
);
alter table public.wishlist_items enable row level security;
create index wishlist_items_product_idx on public.wishlist_items (product_id);

create table public.recently_viewed_products (
  user_id uuid not null references auth.users (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (user_id, product_id)
);
alter table public.recently_viewed_products enable row level security;
create index recently_viewed_user_time_idx on public.recently_viewed_products (user_id, viewed_at desc);
