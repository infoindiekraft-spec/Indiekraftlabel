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

## Audit log

Sensitive admin actions (publishing, price and stock changes, order status changes,
refunds, coupon and content changes, role changes) are recorded with who did them, when,
and what changed. Only admins can read the log.

Sections are added to this guide as they are built (Phase 5).
