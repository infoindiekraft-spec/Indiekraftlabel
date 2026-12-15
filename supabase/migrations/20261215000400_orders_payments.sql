-- P3.2 Orders, payments, coupons. Business functions (create_order_from_cart,
-- confirm_order_payment, release_expired_reservations) arrive in Phase 4.

create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  code extensions.citext not null unique check (code::text ~ '^[A-Za-z0-9_-]{3,32}$'),
  description text,
  discount_type public.discount_type not null,
  -- percent: basis points (1000 = 10%); fixed: paise.
  value bigint not null check (value > 0),
  max_discount_paise bigint check (max_discount_paise is null or max_discount_paise > 0),
  min_cart_paise bigint not null default 0 check (min_cart_paise >= 0),
  starts_at timestamptz,
  expires_at timestamptz,
  usage_limit_total int check (usage_limit_total is null or usage_limit_total > 0),
  usage_limit_per_customer int check (usage_limit_per_customer is null or usage_limit_per_customer > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint coupons_percent_range check (discount_type <> 'percent' or value <= 10000),
  constraint coupons_window check (starts_at is null or expires_at is null or starts_at < expires_at)
);
alter table public.coupons enable row level security;
create trigger coupons_updated_at before update on public.coupons
  for each row execute function public.set_updated_at();

create sequence public.order_number_seq;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  user_id uuid references auth.users (id) on delete set null,
  email extensions.citext not null,
  phone text not null check (phone ~ '^\+?[0-9]{10,15}$'),
  status public.order_status not null default 'pending_payment',
  payment_status public.payment_status not null default 'created',
  shipping_address jsonb not null check (jsonb_typeof(shipping_address) = 'object'),
  billing_address jsonb check (billing_address is null or jsonb_typeof(billing_address) = 'object'),
  subtotal_paise bigint not null check (subtotal_paise >= 0),
  discount_paise bigint not null default 0 check (discount_paise >= 0),
  tax_paise bigint not null default 0 check (tax_paise >= 0),
  shipping_paise bigint not null default 0 check (shipping_paise >= 0),
  total_paise bigint not null check (total_paise >= 0),
  tax_inclusive boolean not null,
  gst_rate_bp int not null check (gst_rate_bp between 0 and 10000),
  coupon_id uuid references public.coupons (id) on delete set null,
  coupon_code text,
  reservation_expires_at timestamptz,
  cancelled_at timestamptz,
  cancellation_reason text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint orders_discount_within_subtotal check (discount_paise <= subtotal_paise),
  -- Total must equal its parts; tax is added only when prices exclude GST.
  constraint orders_total_matches check (
    total_paise = subtotal_paise - discount_paise + shipping_paise
                  + case when tax_inclusive then 0 else tax_paise end
  )
);
alter table public.orders enable row level security;
create index orders_user_id_idx on public.orders (user_id, created_at desc);
create index orders_status_idx on public.orders (status, created_at desc);
create index orders_email_idx on public.orders (email);
create index orders_reservation_idx on public.orders (reservation_expires_at)
  where status = 'pending_payment';
create trigger orders_updated_at before update on public.orders
  for each row execute function public.set_updated_at();

-- Human-readable order numbers: IK-<year>-<6 digits>.
create or replace function public.assign_order_number()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.order_number is null then
    new.order_number := 'IK-' || to_char(now() at time zone 'Asia/Kolkata', 'YYYY') || '-'
                        || lpad(nextval('public.order_number_seq')::text, 6, '0');
  end if;
  return new;
end;
$$;
create trigger orders_assign_number before insert on public.orders
  for each row execute function public.assign_order_number();

-- Allowed order status transitions, enforced for every writer (including service role).
create or replace function public.order_transition_allowed(from_status public.order_status, to_status public.order_status)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select from_status = to_status or (from_status, to_status) in (
    ('pending_payment'::public.order_status, 'confirmed'::public.order_status),
    ('pending_payment', 'payment_failed'),
    ('pending_payment', 'cancelled'),
    ('payment_failed', 'pending_payment'),
    ('payment_failed', 'confirmed'),
    ('payment_failed', 'cancelled'),
    ('confirmed', 'processing'),
    ('confirmed', 'cancelled'),
    ('processing', 'packed'),
    ('processing', 'cancelled'),
    ('packed', 'shipped'),
    ('packed', 'cancelled'),
    ('shipped', 'out_for_delivery'),
    ('shipped', 'delivered'),
    ('out_for_delivery', 'delivered'),
    ('delivered', 'return_requested'),
    ('return_requested', 'returned'),
    ('return_requested', 'delivered'),
    ('returned', 'refund_initiated'),
    ('cancelled', 'refund_initiated'),
    ('refund_initiated', 'refunded')
  );
$$;

create or replace function public.enforce_order_transition()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not public.order_transition_allowed(old.status, new.status) then
    raise exception 'Order % cannot move from % to %', old.order_number, old.status, new.status
      using errcode = 'check_violation';
  end if;
  if new.status = 'cancelled' and old.status <> 'cancelled' then
    new.cancelled_at := coalesce(new.cancelled_at, now());
  end if;
  return new;
end;
$$;
create trigger orders_status_transition before update of status on public.orders
  for each row execute function public.enforce_order_transition();

create table public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  from_status public.order_status,
  to_status public.order_status not null,
  changed_by uuid references auth.users (id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);
alter table public.order_status_history enable row level security;
create index order_status_history_order_idx on public.order_status_history (order_id, created_at);

create or replace function public.log_order_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.order_status_history (order_id, from_status, to_status, changed_by)
    values (new.id, case when tg_op = 'UPDATE' then old.status end, new.status, (select auth.uid()));
  end if;
  return new;
end;
$$;
revoke execute on function public.log_order_status() from public, anon, authenticated;
create trigger orders_log_status after insert or update of status on public.orders
  for each row execute function public.log_order_status();

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  variant_id uuid references public.product_variants (id) on delete set null,
  product_id uuid references public.products (id) on delete set null,
  product_name text not null,
  product_slug text,
  sku text not null,
  size text not null,
  colour text not null,
  image_path text,
  unit_price_paise bigint not null check (unit_price_paise >= 0),
  quantity int not null check (quantity between 1 and 10),
  line_total_paise bigint not null check (line_total_paise >= 0),
  created_at timestamptz not null default now(),
  constraint order_items_line_total check (line_total_paise = unit_price_paise * quantity)
);
alter table public.order_items enable row level security;
create index order_items_order_idx on public.order_items (order_id);
create index order_items_variant_idx on public.order_items (variant_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  provider text not null default 'razorpay',
  provider_order_id text not null unique,
  provider_payment_id text unique,
  amount_paise bigint not null check (amount_paise > 0),
  currency text not null default 'INR' check (currency = 'INR'),
  status public.payment_status not null default 'created',
  method text,
  error_code text,
  error_description text,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.payments enable row level security;
create index payments_order_idx on public.payments (order_id);
create trigger payments_updated_at before update on public.payments
  for each row execute function public.set_updated_at();

create table public.payment_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'razorpay',
  provider_event_id text not null unique,
  payment_id uuid references public.payments (id) on delete set null,
  event_type text not null,
  -- Sensitive fields (card, VPA, contact details) are stripped before storage.
  payload jsonb not null default '{}'::jsonb,
  processed_at timestamptz,
  error text,
  created_at timestamptz not null default now()
);
alter table public.payment_events enable row level security;
create index payment_events_payment_idx on public.payment_events (payment_id);

create table public.coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.coupons (id) on delete restrict,
  order_id uuid not null unique references public.orders (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  email extensions.citext not null,
  discount_paise bigint not null check (discount_paise >= 0),
  created_at timestamptz not null default now()
);
alter table public.coupon_redemptions enable row level security;
create index coupon_redemptions_coupon_idx on public.coupon_redemptions (coupon_id);
create index coupon_redemptions_user_idx on public.coupon_redemptions (coupon_id, user_id);
create index coupon_redemptions_email_idx on public.coupon_redemptions (coupon_id, email);
