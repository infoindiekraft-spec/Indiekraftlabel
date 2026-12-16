# Indiekraft architecture

## Overview

One Next.js App Router application deployed on Vercel, backed by Supabase
(Postgres, Auth, Storage). All business logic and every third-party secret stays on the
server. The browser only ever talks to Next.js and to Supabase through the public anon key,
which Row Level Security (RLS) constrains.

```mermaid
flowchart LR
  B[Browser] -->|RSC / server actions / route handlers| N[Next.js on Vercel]
  B -->|anon key, RLS-limited| S[(Supabase Postgres)]
  B -->|Standard Checkout| RZC[Razorpay Checkout]
  N -->|service role, server only| S
  N --> ST[Supabase Storage]
  N --> RZ[Razorpay Orders API]
  RZ -->|webhook, raw body + HMAC| N
  N --> AI[LLM provider, tool calling]
  N --> RS[Resend email]
  N --> SH[Shipping adapter: Shiprocket or Mock]
```

## Stack (versions checked on npm, 2026-12-14)

| Area | Choice | Version |
|---|---|---|
| Framework | Next.js App Router, React | next 16.5.x, react 19.3.x |
| Language | TypeScript, strict | 6.0.x (7.x not yet supported by typescript-eslint) |
| Styling | Tailwind CSS v4 via `@tailwindcss/turbopack` loader (scaffold default) | 4.3.x |
| Animation | Motion (Framer Motion), GSAP + ScrollTrigger, `@gsap/react` | motion 15, gsap 3.15 |
| Icons | lucide-react | 1.x |
| Data / auth | `@supabase/supabase-js`, `@supabase/ssr` | 2.120, 0.12 |
| Validation | Zod | 4.x |
| Payments | razorpay (Node SDK) | 2.9.x |
| Email | resend | 6.x |
| Tests | Vitest, Playwright | 5.x, 1.66 |

Exact versions are pinned in `package.json` and the lockfile.

## Folders

```
app/                 Routes only: pages, layouts, route handlers, thin server actions
  (store)/           Storefront routes
  account/           Customer account (auth required)
  admin/             Admin area (role checked on the server in layout and in every action)
  api/               Route handlers: razorpay webhook, cron, health
components/          Reusable presentational UI (ui/, layout/, product/, motion/)
features/            Feature modules: cart, checkout, catalogue, stylist, support, admin…
                     Each holds its components, server actions and schemas
lib/                 Shared utilities: money, env, rate limit, validation, errors
services/            External integrations behind interfaces:
  payments/          Razorpay client, signature verification, webhook handling
  shipping/          ShippingProvider interface, shiprocket + mock adapters
  ai/                Provider-agnostic LLM client, tool registry
  email/             Resend client and templates
database/            Typed data-access functions (the only place that queries tables)
supabase/            migrations/, seed.sql (dev only), config
hooks/               Client hooks
types/               Shared types, generated Supabase types
public/placeholders/ Labelled stand-in imagery
tests/               unit/, integration/, e2e/ (Playwright)
docs/                Brand, design system, guides
```

Dependency direction: `app` → `features` → `database` / `services` → `lib`.
Components never import `database` or `services` directly.

## Key principles

- **Server is the authority.** Prices, totals, coupons, stock, tax and shipping are always
  recomputed on the server from database values. Client values are display only.
- **Money** is stored and computed as integer paise (`bigint`). Formatting only at the edge.
- **Every input** to a server action or route handler is parsed with a Zod schema.
- **Authorisation twice:** a server-side check (session + `user_roles`) and RLS in Postgres.
- **Secrets** are read only in server modules via a typed `lib/env.server.ts` guarded with
  `import "server-only"`. Only `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
  and `NEXT_PUBLIC_RAZORPAY_KEY_ID` reach the browser.
- **Integrations behind interfaces** so tests and development use clearly labelled
  mock adapters when credentials are missing. Mock output is always marked TEST/MOCK.

## Rendering

- Next 16.5 runs with `cacheComponents` and `partialPrefetching` enabled (the scaffold
  default). Catalogue reads (home, collections, products) use `"use cache"` with
  `cacheTag`/`cacheLife`; admin changes call `revalidateTag`. Product and collection pages use
  `generateStaticParams` for top items and are rendered on demand for the rest
  (Next's "ISR with Cache Components" guide in `node_modules/next/dist/docs`).
- Per-request data (session, cart) is read inside `<Suspense>` boundaries so the static shell
  still prerenders.
- Catalogue source (P3.6): `database/catalogue` reads Supabase through a cookie-free anon client
  (`lib/supabase/public.ts`) inside `"use cache"` (tag `catalogue`, `cacheLife("minutes")`).
  Filtering, search, sorting, facets and related products run in SQL functions
  (`search_products`, `catalogue_facets`, `related_products`). Without Supabase it falls back
  to the labelled in-code sample data; a parity test keeps both sources in agreement.
- Session reads go through `lib/supabase/server.ts`, which awaits `cookies()` and `io()` so
  nothing after it is prerendered. `proxy.ts` refreshes the session and makes optimistic
  redirects for `/account` and the auth pages.
- Cart, checkout, account, admin: dynamic, per-request.
- Client components only where interaction or animation needs them.

## Inventory and orders

- Stock lives per variant in `inventory`. Checkout runs a Postgres function that, inside one
  transaction, locks the variant rows (`SELECT … FOR UPDATE`), checks availability, creates
  the order and `order_items` with price snapshots, and records reservations.
  Reservations expire if payment does not complete.
- Payment confirmation (verified signature or verified webhook, whichever arrives first)
  moves the order `pending_payment → confirmed` exactly once; idempotency keys on Razorpay
  payment ID and webhook event ID prevent double processing.
- Allowed order status transitions are defined in one table-driven function used by both
  server code and a database check.

## Payments flow

1. Client submits checkout (address, cart ID, coupon).
2. Server validates and reprices, creates the internal order (`pending_payment`) plus a Razorpay order.
3. Client opens Razorpay Standard Checkout with the Razorpay order ID.
4. Client posts `razorpay_order_id`, `razorpay_payment_id`, `razorpay_signature`; server
   verifies HMAC-SHA256(`order_id|payment_id`, key secret) with a timing-safe compare.
5. Webhook `/api/webhooks/razorpay` verifies HMAC over the raw body with the webhook secret,
   stores the event (unique event ID), and applies state changes idempotently.
6. When unsure (timeouts, missing webhooks), a reconciliation job fetches the order from Razorpay.

## AI assistants

- Each assistant is a Server Action (`features/stylist/actions.ts` `askStylist`,
  `features/support/actions.ts` `askHelp`),
  which gives same-origin (CSRF) checks for free. Provider and model come from env vars.
- Stylist (P6.2): tools in `features/stylist/tools.ts` read the catalogue data layer, with
  live stock from `get_variant_availability`; replies carry product cards; `add_to_cart`
  only proposes a line and the customer's tap on the card calls the normal cart action.
  The chat (`stylist-chat.tsx`) shows on collection, product and search pages when
  configured; the conversation is kept for the browser tab in sessionStorage.
- `services/ai`: provider-neutral types and `AiProvider`; `AnthropicProvider` (official SDK,
  `AI_MODEL` default `claude-opus-5-5`) and a labelled `[TEST/MOCK]` provider for development.
  `getAiProvider()` returns null when nothing is configured, and the assistants show a fallback.
- `features/ai`: `defineTool` (Zod input, JSON Schema for the model), `runAssistant` (the
  tool loop: check input, run, send results back, at most 6 rounds), `limits.ts`, `session.ts`
  (signed-in user or hashed guest cookie `ik_ai`), and `chat()` which ties them to storage in
  `database/ai.ts` (only the owner's conversation is ever loaded).
- The model can only call registered tools; each tool validates arguments with Zod and runs
  fixed, parameterised queries through `database/`. No raw SQL from the model.
- Help (P6.3): tools in `features/support/tools.ts` (`list_my_orders`, `verify_order`,
  `get_order_status`, `check_return_eligibility`, `get_policy`, `get_contact_options`,
  `create_support_ticket`). Identity comes from the session, never from model arguments: an
  order is shown only to its signed-in owner, the browser holding its order cookie, or a chat
  that proved it with `verify_order_contact` (recorded in `ai_order_verifications`, 24 hours,
  5 attempts an hour per person). Anyone else gets the same answer as a missing order. Help can
  read and open tickets; it cannot cancel, refund, return or change anything. The shared chat
  UI is `features/ai/chat-ui.tsx`; the Help button shows on every store page except checkout
  (an icon above the Stylist on shopping pages) and from the contact page.
- Rate limiting per IP and per user; message length limits; friendly fallback on failure
  (P6.5: Try again for outages and lost connections, a "still working" note after 10 seconds,
  a question whose answer failed is joined to the next one; see docs/AI_SETUP.md).

## Support requests (P6.4)

- Contact page form (`features/support/ticket-form.tsx`, Server Action `submitTicket`):
  validated with Zod, honeypot field, 5 an hour per person. An order is linked only if the
  signed-in customer owns it or the number matches the email given; an unmatched number is
  kept as text for staff and never confirmed to the sender.
- Customers follow and reply under `/account/support` (reads under RLS; replies through
  `ticket_customer_reply`). Guests have no online thread; the team answers by email.
- Staff work the queue in `/admin/support` (views, search, "customer replied" marker), reply
  through `ticket_staff_reply`, set status and internal notes (status changes are audited),
  and see the Help chat behind assistant tickets (tool lookups by name only).
- Customer emails for replies arrive with Resend in P7.4; until then the admin page reminds
  staff to answer guests from their inbox.

## Rate limiting

Postgres-backed fixed-window counter (no extra service needed). Can be swapped for
Upstash or Vercel KV later through `lib/rate-limit.ts`.

## Environments

- Local: `.env.local`, Supabase local or a dev project, Razorpay test keys, mock shipping.
- Production: Vercel env vars, Supabase production project, Razorpay live keys only after
  test payments and webhooks pass.

## Shipping

- `services/shipping` (P7.1): provider-neutral types and `ShippingProvider` (PIN serviceability
  with courier options, create shipment, assign AWB, request pickup, track, cancel), errors as
  reasons (`ShippingError`: not_configured, auth, rate_limited, rejected, not_found,
  unavailable) with the provider's text kept out, because it can echo addresses and phones.
- `ShiprocketProvider`: Shiprocket API v1 over `fetch` (injectable for tests). Logs in with an
  API user, reuses the token per server instance for up to a day and logs in again once on 401;
  one login at a time. Reads retry once on 5xx or network errors; writes never retry (no
  idempotency key). Status labels map to our `shipment_status` in `shiprocket-status.ts`;
  unknown labels map to null so the stored status is kept.
- `MockShippingProvider`: labelled TEST/MOCK, quotes no prices, PIN 999999 unserviceable, AWBs
  carry their issue time so tracking walks a fixed journey without stored state.
- `getShipping()` returns Shiprocket when all its env values are set, otherwise the mock only
  with `SHIPPING_PROVIDER=mock` outside production, otherwise null; with `parcelFor(units)` from
  `SHIPPING_ITEM_WEIGHT_GRAMS` and `SHIPPING_PARCEL_CM`. Setup: docs/SHIPPING_SETUP.md.
- Delivery estimates (P7.2): `features/shipping/delivery.ts` `checkDelivery()` turns a provider
  answer into off / unknown / unserviceable / serviceable with one date (recommended courier,
  else the slowest quote), cached 30 minutes per PIN, parcel and value band. Used by the
  product page action (`checkPincode`), the checkout estimate (`checkCartDelivery`) and
  `placeOrder`, which refuses unserviceable PIN codes but never blocks on provider outages.
- Shipments (P7.3): `features/shipping/fulfil.ts` books step by step (claim row → provider order →
  AWB → pickup → first tracking read), saving each step so a retry resumes and never books twice;
  one live courier shipment per order (partial unique index). All tracking goes through
  `apply_shipment_tracking` (service role): no backwards moves, scans stored once, the order walks
  forward through allowed statuses with a "Courier update" note, never cancelled or returned
  automatically. Sources: the courier webhook `/api/webhooks/courier-updates` (token in
  `x-api-key`), the daily `/api/cron/sync-shipments`, and staff "Refresh tracking". Customers see
  `TrackingView` on `/track` (order number + email/phone via `verify_order_contact`) and
  `/track/[orderNumber]` (owner or ordering browser).

## Email (P7.4)

- `services/email`: `EmailProvider` with `ResendProvider` (POST `/emails`, Bearer key,
  `Idempotency-Key`; checked against the official `resend` SDK 6.45) and `MockEmailProvider`
  (labelled TEST/MOCK: subjects start `[TEST/MOCK]`, delivered to the local Mailpit through its
  send API, otherwise only logged without the body). Failures are reasons (`EmailError`:
  not_configured, auth, rejected, rate_limited, unavailable), never the provider's text.
- Outbox: triggers queue rows in `email_outbox` in the same transaction as the change (order
  confirmed, shipped, out for delivery, delivered; ticket opened; staff reply; newsletter
  sign-up). `features/email/outbox.ts` `drainOutbox()` claims a batch (`claim_emails`, SKIP
  LOCKED), loads what each email is about, renders `features/email/templates.ts` (escaped HTML
  plus text) and records the result (`finish_email`: sent, retry with backoff, failed, skipped).
  `sendQueuedEmailsSoon()` runs it with `after()` from every action, webhook and cron that can
  queue email; `/api/cron/send-emails` is the daily backstop.
- Links: account holders get their order or request page; guests get `/track` (order number
  plus email or phone). Reply-To is `SUPPORT_EMAIL` when set.
- Newsletter: double opt-in. The confirmation email carries fresh confirm and unsubscribe
  links (32 random bytes; only SHA-256 hashes stored). Both open a page with a button
  (`/newsletter/confirm`, `/newsletter/unsubscribe`) so mail scanners cannot act; mail apps'
  one-click unsubscribe POSTs to `/api/newsletter/unsubscribe` (RFC 8058 headers).
- Account emails (sign-up, password reset, email change, password changed) are Supabase Auth's,
  with the templates in `supabase/templates/`; production uses Resend's SMTP (docs/EMAIL_SETUP.md).

