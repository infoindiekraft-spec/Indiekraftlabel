# Indiekraft database (draft, Phase 1)

Postgres on Supabase. Migrations will live in `supabase/migrations/` (Phase 3).
This draft defines tables, keys and relationships; column details may be refined when the
migrations are written, and this file will be updated to match.

## Conventions

- Primary keys: `uuid default gen_random_uuid()`.
- Every table has `created_at timestamptz default now()`; mutable tables also have
  `updated_at` maintained by a trigger.
- Money: `bigint` paise, with `check (amount >= 0)`. Column names end in `_paise`.
- Enums as Postgres enum types: `order_status`, `payment_status`, `shipment_status`,
  `ticket_status`, `discount_type`, `app_role`.
- RLS enabled on **every** table. Customers see only their own rows. Admin access is via
  `public.is_admin()` (a `security definer` function that checks `user_roles`).
- Sample data only in `supabase/seed.sql`, every row marked as sample.

## Entity relationship diagram

```mermaid
erDiagram
  auth_users ||--|| profiles : has
  profiles ||--o{ user_roles : has
  profiles ||--o{ addresses : saves
  categories ||--o{ products : groups
  products ||--o{ product_images : shows
  products ||--o{ product_variants : has
  product_variants ||--|| inventory : stocks
  collections ||--o{ collection_products : contains
  products ||--o{ collection_products : in
  profiles ||--o| carts : owns
  carts ||--o{ cart_items : holds
  product_variants ||--o{ cart_items : references
  profiles ||--o| wishlists : owns
  wishlists ||--o{ wishlist_items : holds
  products ||--o{ wishlist_items : references
  profiles ||--o{ orders : places
  orders ||--o{ order_items : contains
  product_variants ||--o{ order_items : snapshot_of
  orders ||--o{ payments : paid_by
  payments ||--o{ payment_events : logs
  coupons ||--o{ coupon_redemptions : used_in
  orders ||--o| coupon_redemptions : applies
  orders ||--o{ shipments : ships_in
  shipments ||--o{ shipment_events : tracks
  orders ||--o{ returns : may_have
  order_items ||--o{ returns : item
  profiles ||--o{ support_tickets : opens
  orders ||--o{ support_tickets : about
  support_tickets ||--o{ support_messages : thread
  profiles ||--o{ ai_conversations : has
  ai_conversations ||--o{ ai_messages : contains
  profiles ||--o{ recently_viewed_products : viewed
  products ||--o{ recently_viewed_products : item
```

## Tables

### Identity
- **profiles**: `id` (= `auth.users.id`, PK/FK cascade), full_name, phone, marketing_opt_in.
- **user_roles**: `user_id` FK, `role app_role` (`admin`, `staff`), unique(user_id, role).
- **addresses**: user_id FK, name, phone, line1, line2, city, state, pincode (6 digits check),
  country default 'IN', is_default. Partial unique index: one default per user.

### Catalogue
- **categories**: name, slug unique, parent_id (self FK, nullable), sort_order.
- **products**: name, slug unique, sku unique, description, category_id FK, material,
  care, tags text[], `mrp_paise`, `price_paise` (nullable until the owner sets prices;
  a product cannot be published without a price), is_featured, is_new_arrival,
  is_best_seller, status (`draft`, `active`, `archived`), seo_title, seo_description,
  search vector (generated, GIN index).
- **product_images**: product_id FK cascade, storage_path, alt, kind (`image`, `video`),
  colour (nullable, for colour-specific galleries), sort_order, is_primary.
  Partial unique: one primary per product.
- **product_variants**: product_id FK cascade, sku unique, size, colour, colour_hex,
  `price_override_paise` nullable, is_active. Unique(product_id, size, colour).
- **inventory**: variant_id PK/FK cascade, on_hand int ≥ 0, reserved int ≥ 0,
  check (reserved ≤ on_hand), low_stock_threshold.
- **collections**: name, slug unique, description, banner_path, is_visible, sort_order, seo fields.
- **collection_products**: collection_id, product_id (composite PK), sort_order.

### Shopping
- **carts**: user_id unique nullable, guest_token unique nullable (hashed), coupon_code,
  check (user_id is not null or guest_token is not null).
- **cart_items**: cart_id FK cascade, variant_id FK, quantity 1–10. Unique(cart_id, variant_id).
- **wishlists**: user_id unique. **wishlist_items**: wishlist_id, product_id, unique pair.
- **recently_viewed_products**: user_id, product_id, viewed_at; unique pair (upsert).

### Orders and payments
- **orders**: order_number unique (human-readable, e.g. `IK-2026-000123`), user_id nullable
  (guest), email, phone, status `order_status`, shipping address snapshot (jsonb),
  subtotal / discount / tax / shipping / total `_paise`, tax_inclusive bool, gst_rate_bp,
  coupon_id nullable, reservation_expires_at, payment_status.
- **order_items**: order_id FK cascade, variant_id FK (restrict), product name / size /
  colour / sku / unit_price snapshot, quantity, line_total_paise.
- **payments**: order_id FK, provider default 'razorpay', provider_order_id unique,
  provider_payment_id unique nullable, amount_paise, currency 'INR', status, method.
- **payment_events**: provider_event_id unique (idempotency), payment_id FK nullable,
  event_type, payload jsonb (sensitive fields stripped), processed_at.
- **coupons**: code unique (case-insensitive), discount_type (`percent`, `fixed`), value,
  max_discount_paise, min_cart_paise, starts_at, expires_at, usage_limit_total,
  usage_limit_per_customer, is_active.
- **coupon_redemptions**: coupon_id, order_id unique, user_id nullable, email.

### Fulfilment
- **shipments**: order_id FK, provider, awb unique nullable, courier, status, tracking_url,
  is_mock bool (true when created by the mock adapter).
- **shipment_events**: shipment_id FK cascade, status, description, location, occurred_at,
  unique(shipment_id, occurred_at, status) for idempotent imports.
- **returns**: order_id, order_item_id, reason, status, refund_amount_paise, notes.

### Support and AI
- **support_tickets**: ticket_number unique, user_id nullable, order_id nullable, email,
  category, description, status `ticket_status`, resolution_notes.
- **support_messages**: ticket_id FK cascade, author (`customer`, `agent`, `assistant`), body.
- **ai_conversations**: user_id nullable, session_key, kind (`stylist`, `support`).
- **ai_messages**: conversation_id FK cascade, role, content, tool_name nullable.

### Content and admin
- **site_content**: key unique (e.g. `hero`, `announcement`, `brand_story`), data jsonb, is_published.
- **newsletter_subscribers**: email unique, confirmed_at, unsubscribed_at.
- **audit_logs**: actor_id, action, entity, entity_id, diff jsonb.
- **rate_limits**: key, window_start, count; PK(key, window_start).

## Key database functions (Phase 3–4)

- `is_admin()`: role check used in RLS policies.
- `create_order_from_cart(...)`: locks variant inventory, validates, reserves, snapshots prices.
- `confirm_order_payment(order_id, payment_id)`: idempotent; converts reservations to deductions.
- `release_expired_reservations()`: frees stock for unpaid orders past expiry.
- `transition_order_status(order_id, new_status)`: enforces allowed transitions.
