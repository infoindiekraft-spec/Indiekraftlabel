# Route map

Status: planned in P1.6. Each route is built in the phase listed.

## Storefront
| Route | Purpose | Rendering | Phase |
|---|---|---|---|
| `/` | Homepage (content-managed sections) | Cached shell + cached catalogue reads | P2.1–P2.3 |
| `/collections` | All collections | Cached | P2.4 |
| `/collections/[slug]` | Collection grid, filters, sort. `all` is a virtual collection of the whole catalogue. Filters in the URL: `category`, `size`, `colour` (repeatable), `min`/`max` (rupees), `stock=1`, `flag` (new/best/featured), `sort`, `page` | Partial prerender: static shell, results streamed per request | P2.4, P3.6 |
| `/products/[slug]` | Product page | `generateStaticParams` for top items, on demand for the rest | P2.5, P3.6 |
| `/search` | Search results | Dynamic | P2.6, P3.6 |
| `/cart` | Full cart page (also a drawer) | Dynamic | P2.6, P4.1 |
| `/checkout` | Contact, delivery address, coupon, place order, then Razorpay Checkout (TEST/MOCK window in local testing); guest or signed in; sample mode explains it cannot take orders | Dynamic | P4.5–P4.6 |
| `/order-success`, `/order-failed` | Payment outcome; visible to the order owner or the browser that placed it; failed page retries payment or explains expiry, cancellation and refunds; success page shows delivery progress | Dynamic | P4.6–P4.8 |
| `/track` | Tracking lookup by order number plus email or phone (10 an hour) | Static shell, server action | P7.3 |
| `/track/[orderNumber]` | Tracking for the order owner or the browser that placed it; others get not found | Dynamic | P7.3 |
| `/newsletter/confirm`, `/newsletter/unsubscribe` | Newsletter links from the confirmation email (`?token=`); a button confirms or unsubscribes (noindex) | Dynamic | P7.4 |
| `/about`, `/contact`, `/faq` | Content pages (contact: support request form and Help button, streamed, P6.4) | Cached | P2.6 |
| `/shipping-policy`, `/return-policy`, `/privacy-policy`, `/terms` | Policy drafts (owner/legal review) | Cached | P2.6 |

## Account (sign-in required)
| Route | Purpose | Phase |
|---|---|---|
| `/login`, `/signup`, `/forgot-password`, `/reset-password` | Auth pages (noindex) | P3.4 |
| `/auth/confirm` | Route handler: verifies the token hash from auth emails (signup, recovery, email change) | P3.4 |
| `/auth/callback` | Route handler: Google OAuth code exchange | P3.4 |
| `/account` | Dashboard | P3.5 |
| `/account/orders`, `/account/orders/[orderNumber]` | Order history and detail (tracking, returns, refunds and the return request form from P5.6) | P3.5 / P5.6 |
| `/account/addresses`, `/account/addresses/new`, `/account/addresses/[id]` | Saved addresses | P3.5 |
| `/account/profile` | Profile | P3.5 |
| `/account/wishlist` | Wishlist (saved to the account; guest list merged on sign-in) | P3.5 / P4.2 |
| `/account/returns` | Return requests (list in P3.5; requested from the order page in P5.6, once the return window is set) | P3.5 / P5.6 |
| `/account/support`, `/account/support/[ticketNumber]` | Own support requests, thread and replies | P6.4 |

## Admin (staff or admin role, checked on the server for every page and action, and again by RLS)

Signed-out visitors are redirected to `/login?next=…`; signed-in users without a role get the
not-found page. Staff: catalogue, inventory, orders, returns, support. Admin only: coupons, content,
settings, roles, audit log. Admin pages are `noindex`. Layout and guard: P5.1.

| Route | Phase |
|---|---|
| `/admin` | P5.1 (shell), P5.2 (dashboard) |
| `/admin/products` (list, search, filters), `/admin/products/new`, `/admin/products/[id]` (details, price, photos, sizes and stock, status) | P5.3; photos P5.4 |
| `/admin/collections`, `/admin/collections/new`, `/admin/collections/[id]` (products and order, banner, details) | P5.5 |
| `/admin/inventory` (stock per size; `?stock=low\|out`, `?q=`) | P5.5 |
| `/admin/coupons` (staff read), `/admin/coupons/new`, `/admin/coupons/[id]` (admin only) | P5.5 |
| `/admin/orders` (`?view=to_fulfil\|in_transit\|delivered\|returns\|refunds\|unpaid`, `?q=`), `/admin/orders/[id]` (next step, cancel, tracking, returns, refunds for admins) | P5.6 |
| `/admin/customers` (`?q=`), `/admin/customers/[id]` | P5.6 |
| `/admin/content`, `/admin/content/[key]` (admins: announcement, hero, brand story, editorial, Instagram, six pages) | P5.7 |
| `/admin/settings` (admins: GST, shipping, return window, team) | P5.7 |
| `/admin/audit` (admins; `?kind=`, `?q=`, `?page=`) | P5.7 |
| `/admin/support` (`?view=`, `?q=`, `?page=`), `/admin/support/[id]` | P6.4 |

## API route handlers
| Route | Purpose | Phase |
|---|---|---|
| `/api/webhooks/razorpay` | Razorpay webhook (raw body, HMAC) | P4.7 |
| `/api/webhooks/courier-updates` | Shiprocket tracking webhook (token in `x-api-key`; path avoids "shiprocket") | P7.3 |
| `/api/cron/sync-shipments` | Daily tracking sync for live shipments (`CRON_SECRET`) | P7.3 |
| `/api/cron/send-emails` | Daily backstop: sends queued customer emails (`CRON_SECRET`) | P7.4 |
| `/api/newsletter/unsubscribe` | One-click unsubscribe (POST, `?token=`, RFC 8058) | P7.4 |
| `/sitemap.xml`, `/robots.txt` | SEO | P8.4 |

Mutations other than webhooks use server actions with Zod validation.
