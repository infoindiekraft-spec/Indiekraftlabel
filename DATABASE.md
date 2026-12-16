# Indiekraft database

Postgres on Supabase. The schema is defined by the migrations in `supabase/migrations/`
(the source of truth); this file summarises it. Generated TypeScript types: `types/database.ts`
(`npm run db:types`). Database tests (pgTAP): `supabase/tests/database/` (`npm run db:test`).

## Local development

1. Docker running, then `npm run db:start` (Supabase local stack, unused services skipped).
2. `npx supabase status -o env` → copy `API_URL`, `ANON_KEY`, `SERVICE_ROLE_KEY` into `.env.local`.
3. `npm run db:reset` re-applies all migrations and `supabase/seed.sql`.
4. `npm run db:test` runs the pgTAP suite; `npm run db:lint` runs the schema linter.

## Conventions

- Primary keys: `uuid default gen_random_uuid()`.
- Every table has `created_at timestamptz default now()`; mutable tables also have
  `updated_at` maintained by a trigger.
- Money: `bigint` paise, with `check (amount >= 0)`. Column names end in `_paise`.
- Enums as Postgres enum types: `order_status`, `payment_status`, `shipment_status`,
  `ticket_status`, `discount_type`, `app_role`, `product_status`, `media_kind`, `return_status`.
- RLS enabled on **every** table at creation (deny by default). Customers see only their own
  rows. Admin access is via `public.is_admin()` / `public.is_staff()` (`security definer`
  functions that check `user_roles`, `search_path` pinned).
- Emails are `citext`; coupon codes are case-insensitive `citext`.
- Every function sets `search_path = ''` and uses schema-qualified names.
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
- **store_settings** (P4.4): a single row (`id = true`): prices_include_gst, gst_low_rate_bp,
  gst_high_rate_bp, gst_threshold_paise (per-piece taxable value up to which the low rate
  applies), shipping_fee_paise, free_shipping_min_paise, return_window_days (P5.6; null until
  the owner sets a return policy, which keeps online return requests closed). Everyone can read
  it; only admins can update it. Defaults are placeholders for the owner and their accountant
  to confirm.
- **refunds** (P5.6): order_id, payment_id, provider, provider_refund_id unique, amount_paise,
  reason, status (`pending`, `processed`), is_mock, recorded_only (made in the provider's
  dashboard and recorded here), created_by, processed_at. Customers read their own; staff read
  all; written only through the functions below.

### Fulfilment
- **shipments**: order_id FK, provider, awb unique nullable, courier, status, tracking_url
  (https only), is_mock bool (true when created by the mock adapter). Manual shipments
  (`provider = 'manual'`, entered by staff) follow the order's status (`sync_manual_shipment`).
- **shipment_events**: shipment_id FK cascade, status, description, location, occurred_at,
  unique(shipment_id, occurred_at, status) for idempotent imports.
- **returns**: order_id, order_item_id, quantity, reason, status, refund_amount_paise
  (suggested), notes (staff notes, shown to the customer), received_at, restocked, refund_id,
  created_by.

### Support and AI
- **support_tickets**: ticket_number unique, user_id nullable, order_id nullable, email,
  category, description, status `ticket_status`, resolution_notes.
- **support_messages**: ticket_id FK cascade, author (`customer`, `agent`, `assistant`), body.
- **ai_conversations**: user_id nullable, session_key, kind (`stylist`, `support`).
- **ai_messages**: conversation_id FK cascade, role, content (1 to 20,000 characters),
  tool_name nullable; for assistant replies provider (`anthropic`, `mock`) and input/output
  tokens (P6.1). Tool rows record only which tool ran and `ok`/`failed`. New messages touch
  the conversation's `updated_at`; `purge_ai_conversations(days)` (service role) deletes
  conversations idle longer than that. Written only by the server with the service role.
- **ai_order_verifications** (P6.3): conversation_id + order_id (both FK cascade), verified_at.
  A Help chat that proved a guest order (number plus the email or phone on it); valid 24
  hours, for that conversation only. Written by the server; staff may read; customers cannot.
- `support_tickets.conversation_id` (P6.3): the Help chat that opened the ticket (set null when
  the chat is purged, so tickets outlive it).
- `support_tickets.last_message_at`, `last_author` (P6.4): kept by a trigger on new messages,
  for the "customer replied" queue; `resolution_notes` up to 2,000 characters (staff only).
- `ticket_customer_reply(ticket_id, user_id, body)` (P6.4, service role): the owner's reply;
  `not_found` for anyone else or guest tickets, `closed` for closed tickets; a reply to a
  ticket waiting on the customer or resolved reopens it.
- `ticket_staff_reply(ticket_id, body, status)` (P6.4, staff only, checked inside): adds the
  team's message as the signed-in staff member and sets the status (default waiting on the
  customer) in one step.
- **email_outbox** (P7.4): kind (`order_confirmed`, `order_shipped`, `order_out_for_delivery`,
  `order_delivered`, `ticket_received`, `ticket_reply`, `newsletter_confirm`), ref_id (order,
  ticket, message or subscriber), recipient, status (`queued`, `sending`, `sent`, `failed`,
  `skipped`), attempts, next_attempt_at, provider_id, is_mock, last_error (a short reason),
  sent_at. Unique (kind, ref_id): each email once. Staff read; written by triggers and the
  service role. Triggers: `orders_status_email` (a later shipping email drops an unsent earlier
  one), `support_tickets_created_email`, `support_messages_reply_email` (agent messages only).
  Functions (service role): `enqueue_email`, `claim_emails(limit)` (due rows plus ones stuck in
  sending for 15 minutes; drops rows older than two days), `finish_email(id, result, …)`
  (retry waits 5·attempts² minutes, fails after five).
- `newsletter_subscribers.confirm_token_hash`, `unsubscribe_token_hash`, `tokens_issued_at`
  (P7.4): SHA-256 of the links in the latest confirmation email. `newsletter_signup(email,
  source)` returns `queued`, `recent` (sent in the last 10 minutes) or `subscribed`; coming back
  after unsubscribing needs confirming again. `newsletter_confirm(hash)` (7 days) and
  `newsletter_unsubscribe(hash)`. Service role only.
- `verify_order_contact(order_number, contact)` (P6.3, service role only): returns the order id
  when the email (any letter case) or phone (last 10 digits) matches, otherwise null, with no
  hint about which part failed. Order numbers must look like `IK-2026-000123`.

### Content and admin
- **site_content**: key unique (e.g. `hero`, `announcement`, `brand_story`), data jsonb, is_published.
- **newsletter_subscribers**: email unique, confirmed_at, unsubscribed_at.
- **audit_logs**: actor_id, action, entity, entity_id, diff jsonb.
- **rate_limits**: key, window_start, count; PK(key, window_start).

## Triggers and functions in place (P3.2)

- `set_updated_at()` on every mutable table.
- `handle_new_user()` creates a `profiles` row for each new `auth.users` row.
- `create_variant_inventory()` gives every new variant an `inventory` row (zero stock).
- `set_published_at()` stamps `products.published_at` when a product first goes active.
- Column defaults `next_order_number()` → `IK-<year in IST>-<6 digits>` and `next_ticket_number()` → `TK-<6 digits>` (P3.5; replaced the P3.2 triggers).
- `order_transition_allowed(from, to)` + `enforce_order_transition()` reject disallowed status
  changes for every writer, including the service role; `log_order_status()` writes
  `order_status_history`.
- `rate_limit_hit(key, window_seconds, max)`: atomic fixed-window counter (service role only).
- `get_variant_availability(product_ids)` (P3.3, security definer): `greatest(on_hand - reserved, 0)` per active variant of active products; raw stock counts stay staff-only.

### Storefront catalogue functions (P3.6)

`security definer`, callable by anon; they only ever return active products, active variants
and visible collections/categories.

- `search_products(collection, categories[], sizes[], colours[], min_price, max_price,
  in_stock_only, search, flag, sort, limit, offset)` → `(id, total)` in display order. Size,
  colour and stock filters must hold for one variant. Search requires every term to appear in
  the product's name, description, category, material, tags or colours (substring match; fine
  for a boutique catalogue, revisit with full-text ranking if it grows to thousands).
  Sorts: `recommended` (featured, in stock, sales), `newest`, `price-asc`, `price-desc`,
  `best-selling` (`sales_count`).
- `catalogue_facets(collection)` → jsonb of categories, sizes, colours and price range.
- `related_products(product_id, limit)`: same category (×2) + shared collections + shared tags.

### Seed data

`supabase/seed.sql` is generated from `database/catalogue/sample-data.ts`
(`npm run db:seed:generate`). Every row has `is_sample = true`; the unpriced sample product
stays a draft because an active product needs a price. Never run the seed against production.

### Order status transitions

`pending_payment → confirmed | payment_failed | cancelled`; `payment_failed → pending_payment |
confirmed | cancelled`; `confirmed → processing | cancelled`; `processing → packed | cancelled`;
`packed → shipped | cancelled`; `shipped → out_for_delivery | delivered`;
`out_for_delivery → delivered`; `delivered → return_requested`;
`return_requested → returned | delivered` (request rejected); `returned → refund_initiated`;
`cancelled → refund_initiated` (paid orders); `refund_initiated → refunded`.

### Additions made while writing the migrations

- `products`: `sales_count` (best-selling sort), `published_at`, `is_sample`; checks that an
  active product has a price and that MRP is not below price.
- `categories` / `collections`: `is_sample`, `is_visible`; collections cannot use the slug `all`
  (reserved for the virtual "all products" listing).
- `product_images`: `width`, `height`.
- `carts.guest_token_hash` stores a SHA-256 hash, never the raw cookie token.
- `orders`: `billing_address`, `coupon_code`, `cancelled_at`, `cancellation_reason`; a check
  that the total equals subtotal − discount + shipping (+ tax when prices exclude GST).
- `order_items`: `product_id`, `product_slug`, `image_path` snapshots; line total check;
  per-line `discount_paise`, `tax_paise`, `gst_rate_bp` (P4.4).
- `order_status_history` table (new).
- `payments`: `error_code`, `error_description`, `verified_at`.
- `returns`: `user_id`, `quantity`, `return_status` enum; one open return per order item.
- `support_tickets`: `subject`, `created_via`, category check.

### Shopping functions (Phase 4)

All `security definer`, callable only by the service role.

- Cart (P4.1): `cart_add_item`, `merge_carts`, `cart_variant_details`, `purge_stale_guest_carts`.
- `evaluate_coupon(code, subtotal_paise, user_id, email)` (P4.3) → `(coupon_id, code,
  discount_paise, error, min_cart_paise)`; `error` is `invalid` (unknown, inactive or not
  started: one answer so codes cannot be probed), `expired`, `exhausted`, `used` or
  `min_cart`. Percent discounts round down to the paisa and respect `max_discount_paise`.
- `coupon_uses(coupon_id, user_id, email)` (P4.3): uses that count against limits, i.e.
  redemptions whose order is not `payment_failed` or `cancelled`.
- With `search_path = ''`, citext comparisons must be written `a operator(extensions.=) b`,
  otherwise Postgres silently compares as case-sensitive text.

- `create_order(checkout_token, user_id, email, phone, shipping_address, items, amounts…,
  coupon_code, reservation_minutes)` (P4.5): in one transaction, locks the coupon row and each
  inventory row (in variant id order, so checkouts cannot deadlock), re-checks price, active
  state, free stock and the coupon against the server-computed amounts, reserves the stock,
  and inserts the `pending_payment` order, its item snapshots and the coupon redemption.
  Refusals raise `P0001` with a short code (`empty_cart`, `unavailable`, `price_changed`,
  `insufficient_stock`, `totals_changed`, `coupon_<error>`). The same `checkout_token` returns
  the first order, so double submits create one order.
- `release_order_reservation(order_id, reason)` / `release_expired_reservations(limit)` (P4.5):
  give back reserved stock and cancel unpaid orders; expired ones are released at the start of
  every `create_order` (a schedule is added in Phase 8).
- `confirm_order_payment(provider_order_id, payment_id, amount, method)` (P4.6): idempotent;
  marks the payment captured, commits the order's reserved stock (`on_hand` and `reserved`
  both drop), adds to `sales_count`, confirms the order. Returns `confirmed`,
  `already_confirmed` or `late_payment` (order already cancelled: payment must be refunded).
- `record_payment_failure(...)` (P4.6): marks the attempt failed and the order
  `payment_failed`, keeping the reservation for a retry; never touches a captured payment.
- Webhooks (P4.7): `begin_payment_event` / `finish_payment_event` give each provider event id
  one successful processing (a failed attempt is retried on redelivery; permanent errors are
  kept in `payment_events.error`). `mark_payment_refund` / `mark_payment_refunded` move a late
  payment's order `cancelled → refund_initiated → refunded`. `payments_to_reconcile` lists
  unsettled payments older than a few minutes for the reconciliation job.
- `orders.access_token_hash` (P4.6): SHA-256 of the guest's order cookie token.
- `orders.stock_state`: `reserved` → `committed` (payment confirmed) or `released`.
- Coupon uses are held until an order is cancelled, so a failed payment that is retried keeps
  its use (`coupon_uses` counts every status except `cancelled`).

Tax and shipping arithmetic lives in `features/cart/totals.ts` (pure, unit-tested) and is
applied to the cart and, in P4.5, to orders.

## Admin (P5.1)

- `log_admin_action(action, entity, entity_id, diff)`: the only way to write `audit_logs`.
  Staff only; the actor is `auth.uid()`, never a parameter. Action names are dotted lower case
  (`product.publish`); entity names lower case. Admins read the log (RLS); staff cannot.
- Roles live in `user_roles` (`staff`, `admin`); `is_staff()` / `is_admin()` back every staff
  policy. Granted with `npm run admin:grant`.

- `admin_dashboard(days)` (P5.2): staff only; `days` is 7, 30 or 90 (anything else is 30).
  Returns the overview figures as JSON. Definitions are in the migration header: a sale is a
  captured payment on an order not cancelled, returned or refunded; days are India time.

- Product admin (P5.3): `audit_catalogue_change` triggers on `products`, `product_variants`
  and `inventory` write `audit_logs` rows for changes made by staff (actions `product.create`,
  `product.update`, `product.delete`, `variant.*`, `inventory.adjust`; `diff` holds only the
  changed fields as `[old, new]`). `admin_set_product_status(id, status)` refuses `no_price`
  and `no_variants` when publishing. A deferred constraint trigger refuses
  `last_active_variant` when an on-sale product would be left with no size on sale.

- Product photos (P5.4): Storage bucket `product-media` (public read, 10 MB, JPEG/PNG/WebP/AVIF).
  Staff may upload only to `products/<product uuid>/<8-64 safe chars>.<jpg|png|webp|avif>` or
  `campaigns/<name>.<ext>`; staff read, update and delete. The app checks the stored bytes
  (`lib/image-sniff.ts`) before inserting a `product_images` row with its width and height.
  `audit_product_image_change` logs `image.insert/update/delete` (path, alt, colour, main photo;
  order changes alone are not logged). `admin_reorder_product_images(product, ids[])` needs
  every photo of the product exactly once (`order_mismatch`); `admin_set_primary_image(id)`
  keeps one main photo. The app keeps the main photo first.

- Collections, stock and coupons (P5.5): `audit_catalogue_change` also logs `collection.*` and
  `coupon.*`. `admin_arrange_collection(collection, product_ids[])` (invoker, staff) makes the
  list the collection's products in that order, logging `collection.products` with `added` and
  `removed`; refuses `not_found`, `unknown_product` (unknown or repeated ids). `search_products`
  orders a collection's "recommended" view by stock, then `collection_products.sort_order`.
  `admin_inventory(search, filter, limit, offset)` (invoker, staff) lists sizes of non-archived
  products with `available = on_hand - reserved`; filters `low` (0 < available <= alert level),
  `out` (available 0). `admin_coupon_usage()` (definer, staff) counts uses and discount per coupon
  from orders not cancelled or failed, the same rule checkout applies.

- Orders, returns and refunds (P5.6): `request_return(order, items jsonb, reason)` for the
  customer who owns a delivered order (only within `return_window_days` of the latest delivery;
  refuses `returns_closed`, `window_closed`) or for staff at any time after delivery; items are
  `[{order_item_id, quantity}]` within what is not already in an open or completed return
  (`bad_items`, `already_open`). It moves the order to `return_requested`.
  `admin_decide_return(return, status, note, restock)` (staff): requested → approved / rejected /
  cancelled, approved → received / cancelled; receiving restocks unless told not to; the order
  is then settled to `return_requested`, `returned` or back to `delivered`. Actions are logged
  as `return.*`. `admin_refund_check(order)` (admins) gives the captured payment and what is
  left to refund on a cancelled, returned or refunding order (`not_refundable` otherwise).
  `admin_record_refund(order, provider_refund_id, amount, reason, return_ids, is_mock,
  recorded_only)` (admins) stores a pending refund, links received returns, sets payment
  `refund_pending` and moves a cancelled or returned order to `refund_initiated`; refuses
  `too_much`, `bad_returns`, `duplicate_refund`; logs `order.refund`.
  `mark_payment_refunded(provider_refund_id)` (service role: the `refund.processed` webhook, or
  at once for TEST/MOCK refunds) marks it processed, its returns refunded, the payment
  `refunded` or `partially_refunded`, and the order `refunded` when nothing is pending.
  `admin_customers(search, user_id, limit, offset)` (definer, staff) lists accounts with role,
  order count, spend (paid orders less processed refunds) and last order.

- Content, settings and roles (P5.7): `site_content` rows (one per block key, `data` checked by
  `features/content/schema.ts` on save and read, at most 100 kB) are logged by
  `audit_site_content` (`content.create/update/delete`, entity `content`, id = key, changed
  top-level fields as `[old, new]`). `audit_store_settings` logs `settings.update` (changed
  columns). `audit_user_role` logs `role.grant` / `role.revoke` (entity `user`, with role and
  email), whoever makes the change. `admin_team()` (definer, admins) lists everyone with a role.
  `admin_set_role(email, role, grant)` (definer, admins) refuses `not_found`, `own_admin`,
  `last_admin`. `admin_audit_log(entity, search, limit, offset)` (definer, admins) returns
  entries newest first with the actor's email; search covers action, entity id, actor email and
  details.

## Order status machine (P4.8)

- `order_transition_allowed(from, to)` and the `orders_status_transition` trigger reject illegal
  moves from anyone. `lib/order-status.ts` (`ORDER_TRANSITIONS`) mirrors them; a parity test
  compares every pair.
- `transition_order_status(order_id, status, note)`: staff (or the service role) only. Moves an
  order through fulfilment (`processing`, `packed`, `shipped`, `out_for_delivery`, `delivered`),
  returns (`return_requested`, `returned`) and `cancelled`. Payment states (`pending_payment`,
  `payment_failed`, `confirmed`, `refund_initiated`, `refunded`) are refused with
  `payment_managed`. Cancelling needs a reason; it releases a reservation, or puts committed
  stock back on the shelf and takes it off `sales_count`. Other refusals: `forbidden`,
  `not_found`, `transition_not_allowed`, `reason_required`. Repeating the current status is a
  no-op.
- `order_status_history.note` holds the reason passed for that move (via the transaction
  setting `indiekraft.status_note`); `changed_by` is the signed-in staff member.
