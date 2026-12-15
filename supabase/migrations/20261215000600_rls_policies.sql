-- P3.3 Row Level Security policies.
-- Model: anon and customers read the published catalogue; customers read and manage only
-- their own rows; staff manage catalogue, orders, fulfilment and support; admins also manage
-- roles, coupons, site content, newsletter and audit logs. Orders, payments, tickets and
-- AI logs are written only by trusted server code (service role), never directly by clients.
-- Staff/admin policies are scoped "to authenticated" because anon cannot execute the role helpers.

-- Stock is exposed only as availability through a definer function, never raw counts.
drop view if exists public.variant_availability;

create or replace function public.get_variant_availability(p_product_ids uuid[])
returns table (variant_id uuid, product_id uuid, available int)
language sql
stable
security definer
set search_path = ''
as $$
  select v.id, v.product_id, greatest(i.on_hand - i.reserved, 0)
  from public.product_variants v
  join public.inventory i on i.variant_id = v.id
  join public.products p on p.id = v.product_id
  where v.product_id = any (p_product_ids)
    and v.is_active
    and p.status = 'active';
$$;
grant execute on function public.get_variant_availability(uuid[]) to anon, authenticated, service_role;

-- Identity ----------------------------------------------------------------
create policy "profiles: read own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "profiles: update own" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "profiles: staff read" on public.profiles
  for select to authenticated using ((select public.is_staff()));

create policy "user_roles: read own" on public.user_roles
  for select to authenticated using (user_id = (select auth.uid()));
create policy "user_roles: admin manage" on public.user_roles
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "addresses: owner all" on public.addresses
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "addresses: staff read" on public.addresses
  for select to authenticated using ((select public.is_staff()));

-- Catalogue ---------------------------------------------------------------
create policy "categories: public read visible" on public.categories
  for select to anon, authenticated using (is_visible);
create policy "categories: staff manage" on public.categories
  for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));

create policy "products: public read active" on public.products
  for select to anon, authenticated using (status = 'active');
create policy "products: staff manage" on public.products
  for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));

create policy "product_images: public read for active products" on public.product_images
  for select to anon, authenticated using (
    exists (select 1 from public.products p where p.id = product_id and p.status = 'active'));
create policy "product_images: staff manage" on public.product_images
  for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));

create policy "product_variants: public read active" on public.product_variants
  for select to anon, authenticated using (
    is_active and exists (select 1 from public.products p where p.id = product_id and p.status = 'active'));
create policy "product_variants: staff manage" on public.product_variants
  for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));

create policy "inventory: staff manage" on public.inventory
  for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));

create policy "collections: public read visible" on public.collections
  for select to anon, authenticated using (is_visible);
create policy "collections: staff manage" on public.collections
  for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));

create policy "collection_products: public read" on public.collection_products
  for select to anon, authenticated using (
    exists (select 1 from public.collections c where c.id = collection_id and c.is_visible)
    and exists (select 1 from public.products p where p.id = product_id and p.status = 'active'));
create policy "collection_products: staff manage" on public.collection_products
  for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));

-- Shopping ----------------------------------------------------------------
-- Signed-in carts are the customer's own; guest carts are handled by the server.
create policy "carts: owner all" on public.carts
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "cart_items: owner all" on public.cart_items
  for all to authenticated
  using (exists (select 1 from public.carts c where c.id = cart_id and c.user_id = (select auth.uid())))
  with check (exists (select 1 from public.carts c where c.id = cart_id and c.user_id = (select auth.uid())));

create policy "wishlists: owner all" on public.wishlists
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "wishlist_items: owner all" on public.wishlist_items
  for all to authenticated
  using (exists (select 1 from public.wishlists w where w.id = wishlist_id and w.user_id = (select auth.uid())))
  with check (exists (select 1 from public.wishlists w where w.id = wishlist_id and w.user_id = (select auth.uid())));

create policy "recently_viewed: owner all" on public.recently_viewed_products
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Orders and payments (customers read their own; writes go through the server) ---
create policy "orders: owner read" on public.orders
  for select to authenticated using (user_id = (select auth.uid()));
create policy "orders: staff read" on public.orders
  for select to authenticated using ((select public.is_staff()));
create policy "orders: staff update" on public.orders
  for update to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));

create policy "order_items: owner read" on public.order_items
  for select to authenticated using (
    exists (select 1 from public.orders o where o.id = order_id and o.user_id = (select auth.uid())));
create policy "order_items: staff read" on public.order_items
  for select to authenticated using ((select public.is_staff()));

create policy "order_status_history: owner read" on public.order_status_history
  for select to authenticated using (
    exists (select 1 from public.orders o where o.id = order_id and o.user_id = (select auth.uid())));
create policy "order_status_history: staff read" on public.order_status_history
  for select to authenticated using ((select public.is_staff()));

create policy "payments: owner read" on public.payments
  for select to authenticated using (
    exists (select 1 from public.orders o where o.id = order_id and o.user_id = (select auth.uid())));
create policy "payments: staff read" on public.payments
  for select to authenticated using ((select public.is_staff()));

create policy "payment_events: admin read" on public.payment_events
  for select to authenticated using ((select public.is_admin()));

create policy "coupons: admin manage" on public.coupons
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "coupons: staff read" on public.coupons
  for select to authenticated using ((select public.is_staff()));

create policy "coupon_redemptions: staff read" on public.coupon_redemptions
  for select to authenticated using ((select public.is_staff()));

-- Fulfilment --------------------------------------------------------------
create policy "shipments: owner read" on public.shipments
  for select to authenticated using (
    exists (select 1 from public.orders o where o.id = order_id and o.user_id = (select auth.uid())));
create policy "shipments: staff manage" on public.shipments
  for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));

create policy "shipment_events: owner read" on public.shipment_events
  for select to authenticated using (
    exists (select 1 from public.shipments s join public.orders o on o.id = s.order_id
            where s.id = shipment_id and o.user_id = (select auth.uid())));
create policy "shipment_events: staff manage" on public.shipment_events
  for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));

create policy "returns: owner read" on public.returns
  for select to authenticated using (
    exists (select 1 from public.orders o where o.id = order_id and o.user_id = (select auth.uid())));
create policy "returns: staff manage" on public.returns
  for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));

-- Support and AI ----------------------------------------------------------
create policy "support_tickets: owner read" on public.support_tickets
  for select to authenticated using (user_id = (select auth.uid()));
create policy "support_tickets: staff manage" on public.support_tickets
  for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));

create policy "support_messages: owner read" on public.support_messages
  for select to authenticated using (
    exists (select 1 from public.support_tickets t where t.id = ticket_id and t.user_id = (select auth.uid())));
create policy "support_messages: staff manage" on public.support_messages
  for all to authenticated using ((select public.is_staff())) with check ((select public.is_staff()));

create policy "ai_conversations: owner read" on public.ai_conversations
  for select to authenticated using (user_id = (select auth.uid()));
create policy "ai_conversations: staff read" on public.ai_conversations
  for select to authenticated using ((select public.is_staff()));

create policy "ai_messages: owner read" on public.ai_messages
  for select to authenticated using (
    exists (select 1 from public.ai_conversations c where c.id = conversation_id and c.user_id = (select auth.uid())));
create policy "ai_messages: staff read" on public.ai_messages
  for select to authenticated using ((select public.is_staff()));

-- Content and admin -------------------------------------------------------
create policy "site_content: public read published" on public.site_content
  for select to anon, authenticated using (is_published);
create policy "site_content: admin manage" on public.site_content
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "newsletter: admin manage" on public.newsletter_subscribers
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "audit_logs: admin read" on public.audit_logs
  for select to authenticated using ((select public.is_admin()));

-- rate_limits: no policies; only the service role (which bypasses RLS) touches it.

-- Sequences used by triggers must not be advanced by clients.
revoke usage, select, update on sequence public.order_number_seq from anon, authenticated;
revoke usage, select, update on sequence public.ticket_number_seq from anon, authenticated;
