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

## Products

**Products** lists everything, newest change first. Search by name or SKU; filter by status
or category.

To add a product:

1. **New product**: enter the name, SKU (your product code) and, if known, the selling price
   and MRP. **Create draft**. Drafts are hidden from the store.
2. **Sizes and stock**: choose the sizes, type the colour (and its colour code for the
   swatch), the stock per size, then **Add sizes**. Repeat for each colour. Each size gets its
   own SKU, built from the product SKU.
3. **Photos**: add the photos (see below).
4. **Publish** in the Status panel. It stays disabled until there is a selling price and at
   least one size on sale; the checklist says what is missing.

Prices are in rupees, GST included when the store's prices include GST. The "% off" buttons
set the selling price from the MRP. Leave a size's price empty to use the product price.

Changing stock or a price shows in the store straight away. **Unpublish** hides a product;
**Archive** hides it for good while keeping past orders linked. Only products that have never
been ordered can be deleted. Every change is recorded in the audit log.

## Photos

On a product's page, **Photos**:

- Drag photos onto the box or **Choose photos**; you can pick many at once. Each file shows
  *Added* or why it was not added. JPG, PNG, WebP or AVIF, up to 10 MB, at least 400 px on a
  side. Portrait 4:5 fits best (for example 1600 × 2000 px); other shapes are cropped to 4:5
  and marked so.
- The **first photo is the main photo**: it is shown on product cards and first on the product
  page. Drag photos to reorder them, or use **← Earlier**, **Later →** and **Make main**.
- **Description** is read aloud to people who can't see the photo: say what it shows
  ("Model wearing the shirt, front view"). **Colour shown** is optional.
- **Replace** swaps the file and keeps the description and position. **Delete** asks you to
  confirm; the file is removed from storage.
- **Preview** shows the product page gallery at desktop and phone size.

Changes show in the store straight away for published products. Up to 24 photos per product.

## Audit log

Sensitive admin actions (publishing, price and stock changes, order status changes,
refunds, coupon and content changes, role changes) are recorded with who did them, when,
and what changed. Only admins can read the log.

Sections are added to this guide as they are built (Phase 5).
