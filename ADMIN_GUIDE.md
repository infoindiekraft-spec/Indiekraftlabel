# Indiekraft admin guide

The admin area is at `/admin`. It is separate from the shop, is not indexed by search engines,
and checks your role on the server for every page and every change; the database checks it
again for every row.

## Roles

| Role | Can do |
|---|---|
| `staff` | Products, photos, collections, stock, orders, returns, support |
| `admin` | Everything staff can, plus coupons, site content, store settings, roles and the audit log |

A signed-in account without a role sees the shop's "page not found" at `/admin`.

## Create the first admin

1. Sign up on the site with the owner's email and confirm it from the email.
2. On a trusted computer with the project checked out, set `NEXT_PUBLIC_SUPABASE_URL` and
   `SUPABASE_SERVICE_ROLE_KEY` for the project (in the environment or `.env.local`; never commit
   them or paste them into chat), then run:

   ```bash
   npm run admin:grant -- owner@example.com admin
   ```

3. Sign in and open `/admin`, or use **Open admin** under your account menu.

Add staff the same way with `staff` in place of `admin`. To remove a role:

```bash
npm run admin:grant -- packer@example.com staff --revoke
```

Role changes take effect on the next page load.

## Overview (dashboard)

`/admin` shows the last 30 days by default; switch to 7 or 90 days at the top right.

- **Revenue**: paid orders that are not cancelled, returned or refunded, GST included. Days
  follow India time. The note under it compares with the same number of days before.
- **Needs attention**: orders to pack and ship, parcels on the way, unpaid orders still holding
  stock (released automatically after 30 minutes), and sizes at or below their low-stock
  threshold.
- **Revenue by day**: hover or tap a column, or focus the chart and use the arrow keys, for that
  day's revenue and order count. "Show as a table" lists every day.
- A **TEST/MOCK** note appears when some orders were paid with the test payment provider;
  no money moved for those.

## Audit log

Sensitive admin actions (publishing, price and stock changes, order status changes,
refunds, coupon and content changes, role changes) are recorded with who did them, when,
and what changed. Only admins can read the log.

Sections are added to this guide as they are built (Phase 5).
