# Indiekraft build progress

Last updated: 2026-12-15 by Claude Code cloud session
Current phase: 4 — E-commerce
Next task: P4.7 — Razorpay webhooks, idempotency, reconciliation, failure and retry
Repo approval: 2026-12-14, owner approved Phase 1 batch (P1.1 to P1.7): repo setup, commits, push. Repo: https://github.com/infoindiekraft-spec/Indiekraftlabel (connected and pushed 2026-12-14). 2026-12-14: owner approved Phase 2 batch (P2.1 to P2.6) with commits and pushes to `main`. Owner instruction: work in the GitHub repo checkout, not a separate local copy; push after every task. 2026-12-15: owner approved Phase 3 batch (P3.1 to P3.6) with commits and pushes to `main`. 2026-12-15: owner approved Phase 4 batch (P4.1 to P4.8) with commits and pushes to `main`. Ask again before Phase 5.

## Phase status
| Phase | Status | Notes |
|---|---|---|
| 1 Research and design | done | Brand not inspected (Instagram blocked); interim direction in use |
| 2 Frontend | done | |
| 3 Database and auth | done | Built and tested against the official local Supabase stack (Docker); hosted project still needed from the owner |
| 4 E-commerce | in progress | |
| 5 Admin | todo | |
| 6 AI assistants | todo | |
| 7 Shipping and communication | todo | |
| 8 QA and deployment | todo | |

## Tasks
| ID | Task | Status | Evidence / notes |
|---|---|---|---|
| P1.1 | Inspect existing project directory and repo state | done | No existing Indiekraft repo on GitHub (list_repos "kraft": none); working dir empty. New local repo at /home/user/indiekraft |
| P1.2 | Inspect brand references (Instagram); write docs/BRAND.md | done | Instagram NOT reachable (proxy 403 + DNS fail); nothing inspected. docs/BRAND.md records this and an interim direction with labelled placeholders |
| P1.3 | Visual identity and design system | done | docs/DESIGN_SYSTEM.md (interim tokens: colour, type, spacing, motion). Contrast verified by script |
| P1.4 | Architecture (ARCHITECTURE.md) | done | Stack versions checked on npm 2026-12-14 |
| P1.5 | Data model and ER diagram (DATABASE.md draft) | done | Draft; finalised with migrations in P3.2 |
| P1.6 | Route map; scaffold Next.js project, tooling, lint, test runners | done | Next 16.5.1 scaffold, tokens in app/globals.css, Vitest + Playwright configured, docs/ROUTES.md, .env.example. typecheck/lint/test/build/e2e all pass |
| P1.7 | Record implementation decisions | done | See Decisions |
| P2.1 | Layout shell: announcement bar, nav, footer, mobile nav | done | app/(store)/layout.tsx; components/layout/*; accessible Drawer (focus trap, Esc, scroll lock); browser-only cart store + drawer (replaced by server cart in P4.1); SAMPLE catalogue source in database/catalogue (replaced in P3.6); 34 labelled SVG placeholders. Screenshots checked at 1440px and Pixel 7 |
| P2.2 | Hero with animations and reduced-motion support | done | components/home/hero.tsx: art-directed image (getImageProps, preload), GSAP settle-zoom + desktop-only scroll parallax (gsap.matchMedia), Motion masked word/letter reveals, CTAs, scroll cue. Verified 320–1920px no horizontal overflow; reduced-motion e2e test |
| P2.3 | Remaining homepage sections (data-driven) | done | components/home/sections.tsx: featured collection, new arrivals (scroll-snap rail), best sellers, brand story, editorial, shop by category, featured, Instagram gallery, newsletter. All products via database/catalogue; copy via features/content/site-content.ts (moves to admin in P5.7). GSAP ScrollTrigger reveals + desktop parallax. ProductCard with hover swap, badges, wishlist (browser-only until P4.2) |
| P2.4 | Collection listing and collection page with filters and sort UI | done | /collections, /collections/[slug] (+ virtual `all`). URL-driven filters validated with Zod (features/catalogue/search-params.ts); desktop sidebar (instant apply), mobile bottom sheet; removable chips; sort; pagination; empty state; quick view + quick add modal sharing PurchasePanel with the PDP |
| P2.5 | Product page (gallery, zoom, selectors, size guide, PIN check UI) | done | /products/[slug] static via generateStaticParams. Gallery: desktop thumbnails + hover zoom, mobile swipe strip, full-screen viewer with 2x zoom. PurchasePanel (colour/size/qty, sold-out sizes disabled, clear messages, low stock, Buy now → /cart). Size guide with empty cells (no invented measurements). PIN checker validates, says estimates not available until P7.2. Accordions, related products, recently viewed (browser + fresh server data), Product JSON-LD, OG metadata |
| P2.6 | Search, static/policy pages, cart drawer UI, responsive pass | done | /search, /cart, /about, /contact, /faq and 4 policy pages (DRAFT — OWNER/LEGAL REVIEW REQUIRED; every unknown commitment marked [To be confirmed by Indiekraft]); branded 404 for unmatched URLs (StoreChrome). Responsive sweep: 17 routes × 320/390/768/1024/1440, no overflow, no console errors, 28 internal links none dead |
| P3.1 | Supabase setup, env config, clients | done | Supabase CLI 3.6 local stack in Docker; typed env validation; browser/server/admin clients via @supabase/ssr; Next 16 proxy for session refresh |
| P3.2 | Migrations for all tables, indexes, triggers | done | 5 migrations; RLS on (deny-all) at creation; order status machine in a trigger; pgTAP schema tests; generated `types/database.ts`; `db:*` npm scripts |
| P3.3 | RLS policies plus RLS tests | done | Policies on every table (rate_limits: service role only); customers own rows only; staff vs admin split; orders/payments/tickets written only by server; stock exposed via `get_variant_availability()`; 41 pgTAP RLS tests |
| P3.4 | Auth flows | done | Sign up (email confirmation), sign in, resend confirmation, forgot/reset password, sign out action, Google behind `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED`; token-hash email templates; safe `next` redirects; no account enumeration |
| P3.5 | Account pages | done | /account overview, orders list + detail (status history, payment, shipments with mock marker), addresses CRUD with default handling, profile + change password, wishlist (device-saved until P4.2), returns list; proxy redirects; header account link |
| P3.6 | Catalogue queries wired to storefront; dev seed data | done | SQL functions for search/filters/sort/facets/related; cached cookie-free reads; generated `seed.sql` (all `is_sample`); sample fallback without Supabase with a parity test; sample notice driven by data; newsletter sign-ups stored (rate limited) |
| P4.1 | Persistent cart with guest merge and server-side pricing | done | Server cart (`carts`/`cart_items`, hashed guest token cookie; cookie cart in sample mode); every view priced from the database; stock/unpublished/unpriced line states; change size in cart; guest → account merge on every sign-in path; 50-line cap, 120 changes/min/IP |
| P4.2 | Wishlist and recently viewed | done | Signed-in customers keep both in their account (`wishlists`/`wishlist_items`, `recently_viewed_products`, RLS owner-only, written as the customer); guests keep them in the browser; browser lists merge into the account on sign-in and are then cleared; limits 100 saved / 24 recent; SessionSync replaces CartSync and reloads cart + wishlist when the session flips |
| P4.3 | Coupons with abuse protection | done | `evaluate_coupon` / `coupon_uses` database functions (service role only) are the single set of rules: percent (rounded down, optional cap) or fixed, start/expiry, active flag, total and per-customer limits (by account or email, case-insensitive), minimum cart value. Failed/cancelled orders give their use back. Cart saves one code, re-checks it on every view and shows why it stopped applying. Abuse protection: format check, 10 attempts per 10 min per visitor, one answer for unknown/inactive/future codes. Coupons are unavailable in sample mode (says so) |
| P4.4 | Tax and shipping calculation | done | `store_settings` single row (public read, admin update): GST included or added, apparel slabs (5% / 18% split at ₹2,500 per piece, taxable value after discount), shipping fee, free-shipping threshold. `features/cart/totals.ts` allocates the coupon discount across lines exactly, works out GST per line and on shipping (highest line rate), and the total. Cart shows subtotal, discount, shipping, GST (included or added) and total; per-line tax columns added to `order_items` for P4.5 |
| P4.5 | Checkout and order creation with stock reservation | done | `/checkout` for guests (email) and signed-in customers (saved addresses, save new one); all field errors in one pass. `placeOrder` recomputes everything on the server, then `create_order` re-checks prices, stock and coupon under row locks, reserves stock for 30 minutes and records items, per-line discount/tax and the coupon use; a checkout token makes double submits return one order. Unpaid orders past their reservation are cancelled and their stock released. Cart stays until payment is confirmed. Until P4.6 the placed order says plainly that payment is not connected yet |
| P4.6 | Razorpay order creation, checkout, signature verification | done | Provider interface with a Razorpay adapter (REST orders API, Standard Checkout, HMAC-SHA256 `order_id\|payment_id` verification in constant time) and a TEST/MOCK adapter (only with `PAYMENTS_MOCK=true`, no keys, and never on Vercel production; visibly labelled). Guests reach their order through an httpOnly cookie token (hash stored). `confirm_order_payment` commits reserved stock once (idempotent), counts sales, and flags payments that arrive after the order was cancelled; failures keep the reservation for a retry on the same provider order. `/order-success` and `/order-failed` (retry, expiry, late payment) |
| P4.7 | Razorpay webhooks, idempotency, reconciliation, failure and retry | todo | |
| P4.8 | Order success / failed pages and order status machine | todo | |
| P5.1 | Admin guard (server + RLS) and layout | todo | |
| P5.2 | Dashboard overview and charts | todo | |
| P5.3 | Product CRUD with variants, pricing, publish | todo | |
| P5.4 | Image manager | todo | |
| P5.5 | Collections, inventory, coupons | todo | |
| P5.6 | Orders, customers, returns and cancellations | todo | |
| P5.7 | Content management and audit log | todo | |
| P6.1 | Provider-agnostic LLM client with tool calling, rate limits | todo | |
| P6.2 | Stylist tools and chat UI with product cards | todo | |
| P6.3 | Support assistant tools with ownership checks | todo | |
| P6.4 | Support ticket system and admin support view | todo | |
| P6.5 | Fallback behaviour and AI tests | todo | |
| P7.1 | Shipping interface, Shiprocket adapter, mock adapter | todo | |
| P7.2 | PIN serviceability, rates, estimates in PDP and checkout | todo | |
| P7.3 | Shipment creation, AWB, tracking page and status updates | todo | |
| P7.4 | Resend emails | todo | |
| P8.1 | Typecheck, lint, build all clean | todo | |
| P8.2 | Unit and integration tests | todo | |
| P8.3 | Playwright journeys A to F | todo | |
| P8.4 | Performance, accessibility, SEO audit and fixes | todo | |
| P8.5 | Complete all documentation | todo | |
| P8.6 | Vercel deployment (owner approval and real credentials only) | todo | |
| P8.7 | Final report | todo | |

## In progress right now
None.

## Verification log
| Date | Command / check | Result |
|---|---|---|
| 2026-12-14 | `ls -la /home/user`; GitHub repo search for "kraft" | Empty directory; no existing repo |
| 2026-12-14 | `curl https://www.instagram.com/indiekraftlabel/` and web fetch | Blocked: proxy 403, DNS ENOTFOUND. Brand not inspected |
| 2026-12-14 | `npm run typecheck` | First run failed: `LayoutProps` not found (Next generates it). Script changed to `next typegen && tsc --noEmit`; passes |
| 2026-12-14 | `npm run test` | First run: 1 failed — formatINR gave `₹1,999.5`. Fixed formatter (0 or 2 decimals); 4/4 pass |
| 2026-12-14 | `npm run lint` | Pass, no warnings |
| 2026-12-14 | `npm run build` | Pass (Next 16.5.1, `/` static) |
| 2026-12-14 | `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/opt/pw-browsers/chromium npm run test:e2e` | 2/2 pass (desktop, Pixel 7). Without the env var it fails here: Playwright 1.66 expects browser build 1259, container has 1243 |
| 2026-12-14 | add_repo push access for infoindiekraft-spec/Indiekraftlabel; `git ls-remote` | Push refused (no push access); repo exists, public, empty |
| 2026-12-14 | add_repo (push) retried; `git push -u origin main` | Access granted; Phase 1 history pushed to main |
| 2026-12-14 | P2.1: typecheck, lint, build; Playwright screenshots desktop + mobile menu | Pass. Console 404s are prefetches of routes built later in Phase 2 |
| 2026-12-14 | P2.2 screenshots 1440px + Pixel 7 | Found: wordmark cut off below fold (both), clipped on mobile, footer wordmark caused 6px horizontal scroll at 360px. All fixed; scrollWidth == viewport at 320/360/390/768/1024/1440 |
| 2026-12-14 | Reduced-motion check (Playwright reducedMotion=reduce) | Found bug: hero headline stuck hidden (translateY 100px). Fixed SplitReveal; regression test tests/e2e/reduced-motion.spec.ts |
| 2026-12-14 | `npm run lint`, `npm run build`, `npm run test`, `npm run test:e2e` | Pass: 4 unit, 4 e2e (desktop + mobile) |
| 2026-12-14 | P2.3 full-page screenshots 1440px + Pixel 7 | Found: featured-collection title overflow, newsletter shown twice, ghost button padding clash, Sample badge truncating names on mobile. All fixed and re-checked |
| 2026-12-14 | `npm run test` | 14/14 pass (new: catalogue filter/sort/search/pagination/facets) |
| 2026-12-14 | `npm run test:e2e` | 10/10 pass (new: home sections, no horizontal overflow, newsletter validation + honest not-saved message) |
| 2026-12-14 | P2.4 browser run (filter, sort, quick view, add, mobile sheet) + screenshots | Found: filter form rendered twice (duplicate IDs). Split into FilterSidebar / MobileFilters; re-run clean, no console errors |
| 2026-12-14 | curl unknown collection on fresh server | First hit 200 + noindex, later 404 (documented Cache Components streaming behaviour); test asserts not-found UI + noindex |
| 2026-12-14 | `npm run test` / `npm run test:e2e` | 25/25 unit; 20 e2e pass, 2 skipped by design (device-specific) |
| 2026-12-14 | P2.5 browser run (sold-out size, messages, qty, wishlist, size guide, PIN, viewer, recently viewed, buy now, unpriced) + screenshots | All behave as intended; no console errors; no horizontal overflow on Pixel 7 |
| 2026-12-14 | `npm run test` / `npm run test:e2e` | 25/25 unit; 32 e2e pass, 2 skipped by design. First e2e run had a test race in recently-viewed (fixed by waiting for hydration) |
| 2026-12-14 | P2.6 sweep script (17 routes × 5 widths + internal link check) | First run: overflow up to 75px at 320px on home and product pages (12-col grids without a mobile column; non-wrapping section heading). Fixed with grid-cols-1 + wrapping; re-run clean |
| 2026-12-14 | Phase 2 final: `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`, `npm run test:e2e` | All pass: 25 unit, 42 e2e (desktop + Pixel 7), 2 skipped by design |
| 2026-12-14 | WCAG contrast script on palette | First accent #9A5B3C failed AA on paper-2 (4.25:1); changed to #8A4F32 (5.8 / 5.2). All tokens now ≥ 4.5:1 |
| 2026-12-15 | `npx supabase start -x studio,imgproxy,vector,logflare,edge-runtime,realtime,supavisor,postgres-meta` | Local stack up (Postgres 54322, API 54321, Mailpit 54324). First default start had image pulls refused by the network proxy for unused services; excluded them |
| 2026-12-15 | P3.1: `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`, `curl` on built app with proxy and `.env.local` pointing at local stack | All pass: 28 unit (3 new env tests); build lists `Proxy (Middleware)`; `/` and a product page answer 200 |
| 2026-12-15 | P3.2: `npm run db:reset`, `npm run db:lint`, `npm run db:test`, `npm run typecheck`, `npm run lint` | Migrations apply cleanly; linter: no schema errors; pgTAP 19/19 pass. `supabase test db` image pull from ghcr blob host was refused by the proxy; the CLI fell back to Docker Hub and ran |
| 2026-12-15 | P3.3: `npm run db:reset`, `npm run db:lint`, `npm run db:test`; anon REST requests to inventory/orders/coupons/rate_limits | Lint clean; pgTAP 60/60 (19 schema + 41 RLS). First run: plan count off by one, and the staff inventory check used `lives_ok`, which would also pass on a silently filtered update; changed to assert a returned row. Anon REST returns `[]` for protected tables |
| 2026-12-15 | P3.4: `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`, `npm run test:e2e` (local Supabase + Mailpit) | 43 unit; 54 e2e pass (12 new auth tests on desktop + mobile: signup → confirm email → sign in, unconfirmed blocked, replayed link rejected, wrong password, validation, forgot/reset, off-site `next` ignored), 2 skipped by design. First run: 6 failures from tests matching Next's route announcer (`role=alert`); selectors scoped to `main` |
| 2026-12-15 | P3.5: `npm run db:reset`, `npm run db:test`, `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`, `npm run test:e2e` | pgTAP 60/60; 56 unit; e2e 70 pass, 2 skipped by design (new: account guard + return path, profile, addresses CRUD/default, orders list/detail + other customer's order hidden, empty states, change password + sign out, no sideways scroll). Errors found and fixed on the way: generated types required `order_number` (trigger-filled) → moved to column defaults (migration 0700); account nav read the URL outside Suspense (build error); Supabase auth read `Date.now()` during prerender → `await io()` in the server client; Zod union hid the phone message; duplicate input ids across forms Next keeps mounted (hidden) → `useId` |
| 2026-12-15 | P3.6: `npm run db:reset` (with seed), `npm run db:test`, `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`, `npm run test:e2e` in database mode and again with Supabase variables blank (sample mode) | pgTAP 60/60; 72 unit + integration (16 new parity tests: database functions and sample source agree on 14 filter/search/sort cases, facets, and anon cannot see drafts or inventory); e2e database mode 70 pass / 6 skipped by design; sample mode 44 pass / 32 skipped (database-only tests). Fixed on the way: Next skips `.env.local` under NODE_ENV=test (parity test read 0 rows → uses `process.loadEnvFile`); auth e2e assumed Supabase whenever Mailpit was up; a pgTAP count included orders left by e2e runs; e2e catalogue counts now depend on mode (unpriced sample is a draft in the database) |
| 2026-12-15 | P4.1: `npm run db:reset`, `npm run db:test`, `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`, `npm run test:e2e` (database mode twice, sample mode once) | pgTAP 60/60; 75 unit/integration (3 new pricing tests); e2e database mode 78 pass / 6 skipped (new stateful cart tests: server pricing follows DB price changes, cart shared across tabs, stock caps and shortfalls, size change, sold out, unpublished item, guest → account merge, sign-out); sample mode 44 pass / 40 skipped. Found and fixed: cart refresh reused an in-flight request, so a sign-out could show the old account cart (responses are now sequenced; newest wins); test product left by a timed-out run skewed counts (global cleanup + stateful tests run after read-only ones); pgTAP and parity tests counted rows other tests create (scoped to their fixtures) |
| 2026-12-15 | P4.2: `npm run db:test`, `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`, `npm run test:e2e` (database mode, sample mode) | pgTAP 60/60; 75 unit + 16 integration pass; e2e database mode 82 pass / 6 skipped (new: guest wishlist merges on sign-in, follows the customer to a second browser, removal syncs back; recently viewed follows the customer to a second browser); sample mode 44 pass / 44 skipped (database-only specs) |
| 2026-12-15 | P4.3: `npm run db:reset`, `npm run db:test`, `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`, `npm run test:e2e` (database mode, sample mode) | pgTAP 80/80 (20 new coupon tests: rounding, cap, case, minimum, windows, inactive, total and per-customer limits by account and email, failed payment returns a use, no access for anon/customers); 83 unit + 16 integration pass (8 new coupon tests); e2e database mode 88 pass / 6 skipped (new: apply + minimum + re-check + remove, refused codes, rate limit); sample mode 44 pass / 50 skipped. Found and fixed: with `search_path = ''` citext `=` fell back to case-sensitive text comparison (now `operator(extensions.=)`) |
| 2026-12-15 | P4.4: `npm run db:reset`, `npm run db:test`, `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`, `npm run test:e2e` (database mode, sample mode) | pgTAP 87/87 (7 new settings tests: single row, rate order, anon/customer cannot change, admin can, nobody deletes); 97 unit + integration pass (14 new: discount allocation, inclusive/exclusive GST, slab boundary, per-piece rate, discount moving a slab, shipping tax and free threshold); e2e database mode 89 pass / 6 skipped (new settings stage: inclusive default, exclusive GST + shipping fee + free shipping threshold); sample mode 44 pass / 51 skipped. New Playwright stage `settings` runs store-wide settings tests last and alone; global setup restores default settings |
| 2026-12-15 | P4.5: `npm run db:reset`, `npm run db:test`, `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`, `npm run test:e2e` (database mode, sample mode) | pgTAP 112/112 (25 new: order created, stock reserved, items snapshotted, idempotent token, insufficient stock, stale price, empty cart, subtotal mismatch, unpublished product, coupon re-check, last coupon use not taken twice, release returns stock and coupon use, expiry release); integration: 12 simultaneous orders for 3 units → exactly 3 succeed, reserved = 3; 98 unit + integration pass; e2e database mode 95 pass / 6 skipped (new: guest checkout with validation and stock reservation, signed-in saved address + coupon, item selling out mid-checkout makes no order); sample mode 44 pass / 57 skipped plus the sample-only checkout notice (12/12 pages tests). Found and fixed: PL/pgSQL evaluated a field of an unassigned record when no coupon was used; first submit reported only the email error |
| 2026-12-15 | P4.6: `npm run db:reset`, `npm run db:test`, `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`, `npm run test:e2e` (database mode, sample mode) | pgTAP 133/133 (21 new: failure keeps reservation, amount mismatch, unknown payment, confirm commits stock and sales, payment id of the paying attempt kept, status history, idempotent confirm, failure after confirm ignored, late payment after expiry, no access for customers); 106 unit + integration pass (8 new: Razorpay signature accept/reject/malformed, mock signatures, constant-time compare, provider selection incl. never mock on production); e2e database mode 101 pass / 8 skipped (new: pay → confirmed, stock committed, cart emptied, stranger cannot view; decline → failed page → retry on the same provider order; close → expiry → cancelled, stock released, cart kept); sample mode 46 pass / 63 skipped. Real Razorpay test payments not run: no test keys yet. Found and fixed: test clean-up silently failed because payments (correctly) block deleting their order |

## Decisions (defaults chosen)
- Next.js 16.5.1 with the scaffold defaults `cacheComponents` and `partialPrefetching` on; caching via `"use cache"` + `cacheTag` (Next docs bundled in node_modules/next/dist/docs).
- Tailwind v4 through the `@tailwindcss/turbopack` loader (scaffold default, no PostCSS config).
- Fonts: Fraunces (display) + Inter (UI) via next/font — interim until brand fonts are known.
- Folder layout per ARCHITECTURE.md; `database/` is the only layer that queries tables.
- Money as integer paise everywhere; `lib/money.ts` formats (whole rupees with no decimals, otherwise 2).
- Playwright runs desktop Chrome + Pixel 7 projects against `npm run start` on port 3100; `PLAYWRIGHT_CHROMIUM_EXECUTABLE` optionally points at a preinstalled browser.
- Kept the `AGENTS.md` that Next generates (it re-creates it on `next dev`).
- Phase 2 storefront reads a development SAMPLE catalogue (database/catalogue/sample-data.ts) behind the same functions Supabase will implement in P3.6. Every sample product is named "Sample …", badged, and a site-wide notice says the data is not Indiekraft stock.
- Phase 2 cart lives in the browser (localStorage) for display only; checkout button is disabled with a visible note until P4.
- Newsletter form validates on the server but says plainly that the email was not saved until Supabase (P3).
- React Bits not used so far: its site is outside this session's network allowlist; equivalent effects are built with GSAP/Motion.
- lucide-react 1.x has no brand icons; Instagram glyph is a small inline SVG.
- Unknown dynamic slugs may answer the first request with HTTP 200 + `noindex` instead of 404 (Cache Components streams the shell first; Next docs, loading.md "Status codes"). Accepted: crawlers do not index it and repeat requests get 404.
- Collection filters are a GET form + URL params: results are server-rendered, shareable, and work without JavaScript.
- TypeScript pinned to 6.0.x: typescript-eslint 8.75 supports only <6.1 (TS 7.0.2 is latest).
- Rate limiting backed by Postgres (no extra service); swappable later.
- Interim visual direction (Fraunces + Inter, paper/ink/clay palette) until real brand assets arrive — Instagram unreachable.
- Development and tests run against the official Supabase local stack (CLI 3.6, Docker) until the owner's hosted project exists. The CLI uses `supabase/config.jsonc`; edited for: email confirmation on, password min 8, redirect URLs for ports 3000/3100/3200, unused services off. The CLI suggested an experimental stack; not adopted.
- Supabase is optional at runtime: with no keys the store still runs on the sample catalogue, and features that need Supabase say so instead of failing. Env validated with Zod in `lib/env.public.ts` and `lib/env.server.ts` (`server-only`).
- Clients in `lib/supabase/`: browser (anon key), server (anon key + cookies, RLS applies), admin (service role, server-only), and `proxy.ts` (Next 16 proxy, formerly middleware) refreshing the session via `getClaims()`.
- Schema details beyond the Phase 1 draft are listed in DATABASE.md ("Additions made while writing the migrations"). Order status transitions are enforced in a trigger so no writer, including the service role, can skip states.
- RLS roles: staff manage catalogue, inventory, orders, fulfilment, returns, support; admins additionally manage roles, coupons, site content, newsletter and read audit/payment event logs. Customers never insert or update orders, payments, tickets or AI logs directly; server code does that with the service role after validation. Raw stock counts are staff-only; the storefront reads availability through `get_variant_availability()`.
- Auth emails use token-hash links to `/auth/confirm` (custom templates in `supabase/templates/`), so confirmation works even when the link is opened on another device; PKCE code exchange is only used for Google OAuth. Sign-up, resend and forgot-password always show the same message whether or not the email has an account. Auth email links use the request host only for localhost; otherwise `NEXT_PUBLIC_SITE_URL` (Supabase also checks its redirect allow-list).
- Account pages: a static shell with the session read inside Suspense (Cache Components). `proxy.ts` makes optimistic redirects (signed out → `/login?next=…`; signed in away from `/login` and `/signup`); every page still calls `requireUser()` and RLS limits rows. After sign-in the default destination is `/account`.
- Catalogue (P3.6): database mode whenever Supabase is configured, else the in-code sample. Reads are `"use cache"` with tag `catalogue` and `cacheLife("minutes")`, so shown stock can lag by about a minute; checkout re-checks stock under lock (P4.5). The unpriced sample product is a draft in the database (an active product needs a price), so "price coming soon" is only seen in sample mode.
- Newsletter sign-ups are stored with the service role and limited to 5 per 10 minutes per hashed IP (`rate_limit_hit`). No confirmation email or unsubscribe link yet: those come with email in P7.4, and nothing is sent before then.
- Cart (P4.1): the server is the source of truth. Guests get a random 256-bit token in an httpOnly cookie (only its SHA-256 is stored); signed-in carts are keyed by user id. Cart writes use the service role after the server identifies the owner (guest carts have no auth user for RLS). Prices, availability and product state are read fresh for every cart view (not cached), so the cart never shows a stale price. The browser learns about sign-in/sign-out from the presence of the Supabase session cookie and reloads the cart. A one-time import moves carts saved by the Phase 2 preview into the server cart.
- Playwright: tests that change shared database state live in `*.stateful.spec.ts` and run after the read-only projects; a global setup removes leftover test products.
- Database tests use pgTAP via `supabase test db` (official Supabase tooling).
- Started as a local git repo, then moved to the owner's GitHub repo infoindiekraft-spec/Indiekraftlabel once access worked; history kept, branch `main`.
- Wishlist and recently viewed (P4.2): for signed-in customers the account is the source of truth and writes run as the customer, so RLS limits them to their own rows and only published products can be saved. Wishlist changes show at once and roll back with a message if the server refuses. Guest lists stay in localStorage and are merged (then cleared) at the first sync after sign-in; signing out shows the device list again, which is empty after a merge.
- Coupons (P4.3): rules live in one database function used by the cart now and by order creation in P4.5, which locks the coupon row first so the last use cannot be taken twice. A use is held from order creation and given back if payment fails or the order is cancelled. Percent discounts round down to the paisa. Guests are checked against per-customer limits by email at checkout. A coupon that stops applying stays on the cart with the reason, rather than disappearing silently. Rate limiting keys on the client IP from `x-forwarded-for`, which Vercel sets; behind another proxy this must be revisited.
- Tax and shipping (P4.4): defaults are listed prices include GST (MRP must include all taxes in India), apparel GST 5% up to ₹2,500 per piece and 18% above (taxable value after discount), shipping ₹0, no free-shipping threshold. These are placeholders until the owner and their accountant confirm them; the shipping fee must come from the owner. Shipping is taxed at the highest line rate (it follows the main supply). CGST/SGST vs IGST split needs the seller's state and GSTIN and is left to invoicing. Amounts round half up to the paisa per line.
- Checkout (P4.5): the order phone is the delivery address phone (one number to fill in). Stock is reserved for 30 minutes from order creation; the cart is kept until payment is confirmed, so a failed or abandoned payment leaves the cart intact. A coupon use is held until the order is cancelled. Tax amounts are computed in TypeScript (one implementation, unit-tested) and stored per line; the database re-checks every price, the discount and the subtotal under lock, so a stale or tampered amount cannot create an order.
- Payments (P4.6): one Razorpay order per shop order, reused for retries (Razorpay refuses to take a second payment on a paid order, so retries cannot double-charge). The browser callback confirms after signature verification; the webhook (P4.7) confirms independently; both go through the same idempotent `confirm_order_payment`. Guest order access is an httpOnly cookie per order holding a random token, with only its hash stored. A TEST/MOCK provider follows Razorpay's contract for local and automated testing; it needs `PAYMENTS_MOCK=true` and no keys, and is refused on Vercel production. The Razorpay key id is read on the server at runtime (`RAZORPAY_KEY_ID`, replacing `NEXT_PUBLIC_RAZORPAY_KEY_ID`) and sent to the browser only when a payment starts.

## Owner input needed

- [ ] A Supabase project (free tier is fine to start): project URL, anon key and service role key, entered as environment variables (never in chat). Preferred region (Mumbai, ap-south-1, is closest to Indian customers).
- [ ] Policy content: shipping, returns/refunds/cancellation, privacy and terms details (pages are drafts with [To be confirmed] markers), seller legal name, address, GSTIN, grievance officer.
- [ ] Size guide measurements per category (chest, length, shoulder; waist, hip, inseam) — size guide shows empty cells until then.
- [ ] Brand assets: logo (SVG), colours, fonts, campaign and product photos, categories, brand story, contact details — site uses labelled placeholders until then.

- [ ] For the hosted Supabase project: copy the three email templates from `supabase/templates/` into Auth > Email Templates, set Site URL and redirect URLs to the live domain, and configure custom SMTP (for example Resend) — the built-in sender is heavily rate limited.
- [ ] Google login (optional): a Google OAuth client ID and secret, entered in Supabase Auth > Providers; then set `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED=true`.
- [ ] Tax and shipping (P4.4), to confirm with your accountant: do listed prices include GST (default yes); GST rates for your products (default apparel slabs 5% up to ₹2,500 per piece, 18% above); your shipping fee (default ₹0) and any free-shipping threshold (default none). Stored in `store_settings`; editable in admin from Phase 5.
- [ ] Razorpay test keys (P4.6): from the Razorpay Dashboard in Test Mode (Account & Settings > API keys), set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` as environment variables in Vercel (and in your local `.env.local`). Never paste them in chat. Real test payments (UPI/card test credentials) can then be made end to end.
- [ ] Coupons (P4.3): the codes you want to run (type, value, limits, dates). Until admin coupon screens arrive in Phase 5 they can be added in the Supabase table editor.

## Credentials status
| Service | Status (missing / test / live) | Adapter in use |
|---|---|---|
| Supabase | local dev stack only (hosted project missing) | local Docker stack |
| Razorpay | missing (code ready; needs test keys) | TEST/MOCK provider in local e2e only |
| AI provider | missing | — |
| Resend | missing | — |
| Shiprocket | missing | — |
| Google OAuth | missing | — |

## Known issues and TODO
- [ ] PIN checker validates only; serviceability and estimates arrive in P7.2.
- [ ] Size guide shows empty cells until the owner supplies measurements.
- [ ] JSON-LD/OG URLs are relative until `metadataBase` / site URL is set (P8.4).
- [ ] Checkout stays disabled until P4.5. Stale guest carts need a scheduled `purge_stale_guest_carts()` call (P8 deployment).
- [ ] Newsletter: sign-ups are stored; double opt-in confirmation and unsubscribe links arrive with email (P7.4). Form is on the homepage only; footer links to Instagram.
- [ ] Product media from Supabase Storage needs the bucket and `images.remotePatterns` (P5.3); seeded products use local placeholders.
- [ ] Catalogue search is substring-based in SQL; revisit ranking (full-text) if the catalogue grows to thousands of products.
- [ ] Local test runs leave test users, orders and subscribers in the local database; `npm run db:reset` clears them.
- [ ] Returns are listed but requested via Contact until P5.6.
- [ ] Security headers / Content-Security-Policy (P8): must allow `checkout.razorpay.com` (script), `api.razorpay.com` (connect) and Razorpay frames.
- [ ] Order confirmation emails arrive with Resend in P7.4; until then the success page is the confirmation.
- [ ] Repo https://github.com/infoindiekraft-spec/Indiekraftlabel is public: owner may want to make it private.

## Phase reports
### Phase 3 report (2026-12-15)
**Implemented:** Supabase CLI local stack config; typed env validation (public / server-only); Supabase clients (browser, server with cookies, admin service role, cookie-free public) and a Next 16 `proxy.ts` that refreshes sessions and redirects optimistically; 9 migrations covering every table in DATABASE.md plus `order_status_history`, with constraints, indexes, triggers (updated_at, profile on sign-up, inventory per variant, published_at, order status machine + history log) and number defaults; RLS on every table with customer/staff/admin policies; storefront SQL functions (availability, search, facets, related) and a Postgres rate limiter; auth (sign up with email confirmation, sign in, resend, forgot/reset password, sign out, Google behind a flag) with token-hash email templates; account area (overview, orders + detail, addresses, profile + password, wishlist, returns); catalogue switched to Supabase with a generated sample seed; newsletter storage.
**Tests:** pgTAP 60 (19 schema, 41 RLS); Vitest 72 (unit + 16 catalogue parity); Playwright 70 in database mode (desktop + Pixel 7) and 44 in sample mode — all passing, skips by design (see Verification log).
**Errors found and fixed:** CLI image pulls blocked for unused services (excluded them); type generation needed column defaults instead of trigger-filled numbers; URL read outside Suspense; `Date.now()` in Supabase auth during prerender (`await io()`); duplicate input ids across pages Next keeps mounted (`useId`); a Zod union hiding a field message; several test-selector issues (route announcer `role=alert`, substring text matches, env loading under NODE_ENV=test).
**Needs from the owner:** a hosted Supabase project (Mumbai region) with keys entered as environment variables; email templates, redirect URLs and SMTP set in that project; optional Google OAuth credentials. Everything else in "Owner input needed" is unchanged.
**Next:** Phase 4 (cart in the database with guest merge and server pricing, wishlist/recently viewed sync, coupons, tax and shipping, checkout with stock reservation, Razorpay test mode) — needs owner approval.

### Phase 2 report (2026-12-14)
**Implemented:** storefront layout (announcement bar, sample-data notice, sticky header, mobile menu drawer, footer); animated hero (art-directed image, GSAP zoom + parallax, Motion text reveals, reduced-motion safe); data-driven homepage sections; product card (hover swap, badges, wishlist); collection pages with URL-driven filters (category, size, colour, price, stock), sort, pagination, mobile filter sheet, quick view + quick add; product page (gallery with zoom and full-screen viewer, colour/size/quantity with stock rules, size guide, PIN check, related, recently viewed, JSON-LD); search; cart drawer and cart page; about, contact, FAQ and policy drafts; branded 404.
**Data:** everything reads through database/catalogue, currently a clearly labelled SAMPLE source; P3.6 swaps in Supabase without UI changes. Cart, wishlist and recently viewed are browser-only until Phase 4.
**Files:** app/(store)/**, app/not-found.tsx, components/{home,layout,motion,product,ui}/**, features/{cart,catalogue,content,newsletter,product,shipping,wishlist}/**, database/catalogue/**, lib/{catalogue,gsap,local-store,variants}.ts, hooks/use-dialog-behaviour.ts, scripts/generate-placeholders.mjs, public/placeholders/*, tests/unit/*, tests/e2e/*.
**Tests:** 25 unit tests (money, catalogue query, URL params, variant rules); 42 Playwright tests on desktop and Pixel 7 (home, reduced motion, collections, product, cart, search, policies, 404, overflow). All pass.
**Errors found and fixed:** hero wordmark below fold / clipped on mobile; reduced-motion headline stuck invisible; horizontal overflow at 320–390px (three causes); duplicate filter forms with duplicate IDs; Tailwind class clashes in buttons; cart drawer state persisted across reloads; recently-viewed history truncation; client component given a server render function.
**Known limitations:** first request to an unknown collection/product slug streams HTTP 200 + noindex (documented Next behaviour); checkout disabled; newsletter and PIN check do not store or estimate anything yet (they say so).
**Needed from owner:** Phase 3 approval and Supabase project; brand assets; policy details; size guide measurements.
### Phase 1 report (2026-12-14)
**Implemented:** repo and progress tracking; brand notes (Instagram could not be reached, so nothing real was inspected; interim direction documented); design system tokens with checked contrast; architecture; database draft with ER diagram; route map; Next.js 16.5 project with Tailwind v4, Motion, GSAP, Supabase clients, Zod, Vitest and Playwright; INR money helper with tests; temporary home page.
**Files:** PROGRESS.md, README.md, ARCHITECTURE.md, DATABASE.md, docs/BRAND.md, docs/DESIGN_SYSTEM.md, docs/ROUTES.md, .env.example, .gitignore, package.json, next.config.ts, tsconfig.json, eslint.config.mjs, vitest.config.mts, playwright.config.ts, app/layout.tsx, app/page.tsx, app/globals.css, lib/money.ts, tests/unit/money.test.ts, tests/e2e/smoke.spec.ts.
**Tests:** typecheck, lint, 4 unit tests, production build, 2 e2e tests — all passing (see Verification log).
**Errors fixed:** accent colour failed AA contrast on cards; `tsc` lacked Next's generated route types; INR formatter printed `₹1,999.5`; Playwright browser version mismatch in this container.
**Needed from owner:** brand assets and details; approval to start Phase 2.
