-- P3.2 Fulfilment, support, AI conversations, content and admin tables.

create table public.shipments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  provider text not null,
  provider_shipment_id text,
  awb text unique,
  courier text,
  status public.shipment_status not null default 'pending',
  tracking_url text,
  estimated_delivery date,
  -- True when created by the development mock adapter; never shown as live tracking.
  is_mock boolean not null default false,
  shipped_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.shipments enable row level security;
create index shipments_order_idx on public.shipments (order_id);
create trigger shipments_updated_at before update on public.shipments
  for each row execute function public.set_updated_at();

create table public.shipment_events (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null references public.shipments (id) on delete cascade,
  status text not null,
  description text,
  location text,
  occurred_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (shipment_id, occurred_at, status)
);
alter table public.shipment_events enable row level security;

create table public.returns (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  order_item_id uuid not null references public.order_items (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  quantity int not null default 1 check (quantity >= 1),
  reason text not null check (char_length(reason) between 3 and 1000),
  status public.return_status not null default 'requested',
  refund_amount_paise bigint check (refund_amount_paise is null or refund_amount_paise >= 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.returns enable row level security;
create index returns_order_idx on public.returns (order_id);
create index returns_user_idx on public.returns (user_id);
create unique index returns_one_open_per_item on public.returns (order_item_id)
  where status in ('requested', 'approved', 'received');
create trigger returns_updated_at before update on public.returns
  for each row execute function public.set_updated_at();

create sequence public.ticket_number_seq;

create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_number text not null unique,
  user_id uuid references auth.users (id) on delete set null,
  order_id uuid references public.orders (id) on delete set null,
  email extensions.citext not null,
  category text not null check (category in (
    'order', 'payment', 'delivery', 'return', 'exchange', 'cancellation', 'refund', 'product', 'other'
  )),
  subject text check (char_length(subject) <= 200),
  description text not null check (char_length(description) between 1 and 5000),
  status public.ticket_status not null default 'open',
  resolution_notes text,
  created_via text not null default 'form' check (created_via in ('form', 'assistant', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.support_tickets enable row level security;
create index support_tickets_user_idx on public.support_tickets (user_id, created_at desc);
create index support_tickets_status_idx on public.support_tickets (status, created_at desc);
create trigger support_tickets_updated_at before update on public.support_tickets
  for each row execute function public.set_updated_at();

create or replace function public.assign_ticket_number()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.ticket_number is null then
    new.ticket_number := 'TK-' || lpad(nextval('public.ticket_number_seq')::text, 6, '0');
  end if;
  return new;
end;
$$;
create trigger support_tickets_assign_number before insert on public.support_tickets
  for each row execute function public.assign_ticket_number();

create table public.support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets (id) on delete cascade,
  author text not null check (author in ('customer', 'agent', 'assistant')),
  author_id uuid references auth.users (id) on delete set null,
  body text not null check (char_length(body) between 1 and 5000),
  created_at timestamptz not null default now()
);
alter table public.support_messages enable row level security;
create index support_messages_ticket_idx on public.support_messages (ticket_id, created_at);

create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  -- Hash of an anonymous session cookie for guests.
  session_key text,
  kind text not null check (kind in ('stylist', 'support')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ai_conversations_has_owner check (user_id is not null or session_key is not null)
);
alter table public.ai_conversations enable row level security;
create index ai_conversations_user_idx on public.ai_conversations (user_id, updated_at desc);
create index ai_conversations_session_idx on public.ai_conversations (session_key);
create trigger ai_conversations_updated_at before update on public.ai_conversations
  for each row execute function public.set_updated_at();

create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations (id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'tool')),
  content text not null,
  tool_name text,
  created_at timestamptz not null default now()
);
alter table public.ai_messages enable row level security;
create index ai_messages_conversation_idx on public.ai_messages (conversation_id, created_at);

create table public.site_content (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z0-9_]+$'),
  data jsonb not null default '{}'::jsonb,
  is_published boolean not null default false,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.site_content enable row level security;
create trigger site_content_updated_at before update on public.site_content
  for each row execute function public.set_updated_at();

create table public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email extensions.citext not null unique,
  source text,
  confirmed_at timestamptz,
  unsubscribed_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.newsletter_subscribers enable row level security;

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null,
  entity text not null,
  entity_id text,
  diff jsonb,
  created_at timestamptz not null default now()
);
alter table public.audit_logs enable row level security;
create index audit_logs_entity_idx on public.audit_logs (entity, entity_id, created_at desc);
create index audit_logs_actor_idx on public.audit_logs (actor_id, created_at desc);

create table public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  count int not null default 0 check (count >= 0),
  primary key (key, window_start)
);
alter table public.rate_limits enable row level security;
create index rate_limits_window_idx on public.rate_limits (window_start);

-- Atomic fixed-window rate limiter: returns true while the caller is within the limit.
create or replace function public.rate_limit_hit(p_key text, p_window_seconds int, p_max int)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_window timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_count int;
begin
  insert into public.rate_limits as r (key, window_start, count)
  values (p_key, v_window, 1)
  on conflict (key, window_start) do update set count = r.count + 1
  returning r.count into v_count;
  return v_count <= p_max;
end;
$$;
revoke execute on function public.rate_limit_hit(text, int, int) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, int, int) to service_role;
