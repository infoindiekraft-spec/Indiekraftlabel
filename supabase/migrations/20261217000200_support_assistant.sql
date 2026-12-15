-- P6.3: support assistant.
-- A guest proves an order is theirs (order number plus the email or phone on it) inside one
-- assistant conversation. The proof is kept here, tied to that conversation (which only its
-- owner's browser can continue), so later questions in the same chat need no repeat.
-- Written only by the server (service role); staff may read them to see how a chat
-- proved an order. Customers never see them.

create table public.ai_order_verifications (
  conversation_id uuid not null references public.ai_conversations (id) on delete cascade,
  order_id uuid not null references public.orders (id) on delete cascade,
  verified_at timestamptz not null default now(),
  primary key (conversation_id, order_id)
);
alter table public.ai_order_verifications enable row level security;
create index ai_order_verifications_order_idx on public.ai_order_verifications (order_id);
create policy "ai_order_verifications: staff read" on public.ai_order_verifications
  for select to authenticated using ((select public.is_staff()));

-- Tickets the assistant opens keep a link to the chat, so staff can read the context.
alter table public.support_tickets
  add column conversation_id uuid references public.ai_conversations (id) on delete set null;
create index support_tickets_conversation_idx on public.support_tickets (conversation_id) where conversation_id is not null;

-- Same order, email or phone checks as checkout, done in the database so the comparison is
-- exact (email case-insensitive; phone by its last 10 digits) and nothing about the order
-- leaks on a mismatch. Service role only.
create or replace function public.verify_order_contact(p_order_number text, p_contact text)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_contact text := btrim(coalesce(p_contact, ''));
  v_digits text := regexp_replace(v_contact, '\D', '', 'g');
begin
  if p_order_number is null or p_order_number !~ '^IK-\d{4}-\d{6}$' or v_contact = '' then
    return null;
  end if;
  select o.id into v_id
    from public.orders o
   where o.order_number = p_order_number
     and (
       (position('@' in v_contact) > 0 and lower(o.email::text) = lower(v_contact))
       or (position('@' in v_contact) = 0 and length(v_digits) >= 10
           and right(regexp_replace(o.phone, '\D', '', 'g'), 10) = right(v_digits, 10))
     );
  return v_id;
end;
$$;
revoke all on function public.verify_order_contact(text, text) from public, anon, authenticated;
grant execute on function public.verify_order_contact(text, text) to service_role;
