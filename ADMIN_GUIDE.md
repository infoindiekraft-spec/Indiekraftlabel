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

## Collections

**Collections** lists them in store order. **New collection**: give it a name (the web
address is made from it), a description and a position (lower numbers come first). Then:

- **Products**: type a product name or SKU under *Add products* and choose **Add**. Use ↑ and ↓
  (or drag on a computer) to set the order; this is the collection page's *Recommended* order,
  except that sold-out products move to the end. **Remove** takes a product out of the
  collection only. Drafts and archived products stay listed but are not shown in the store.
- **Banner**: a landscape photo (16:10 fits best, for example 2400 × 1500 px). Replace or
  remove it any time.
- **Visible in the store**: untick to hide the collection and its page without losing it.

Deleting a collection keeps its products.

## Inventory

**Inventory** shows every size of every product that is not archived:

- **On hand**: what you have. Type the new count and **Save**.
- **Held**: reserved for orders waiting for payment (released after 30 minutes if unpaid).
  On hand can't go below it.
- **Available**: on hand minus held: what customers can buy. 0 shows *Sold out* in the store.
- **Alert at**: when available falls to this number or below, the size shows as *Low* here and
  on the Overview.

Use **Running low** and **Sold out** to see what needs restocking.

## Coupons

Everyone on the team can see **Coupons**; only admins can create or change them.

**New coupon**: the code customers type (not case-sensitive), a percentage or an amount off,
and optionally the most a percentage can take off, a minimum order, start and end (India
time), a total number of uses and uses per customer (counted by account and by email). The form
shows what customers get as you type. Discounts apply to the cart subtotal, before shipping.

Untick **On** to stop new uses at once; orders already placed keep their discount. A coupon
that has been used can't be deleted, only switched off. Uses count orders that weren't
cancelled.

## Audit log

Sensitive admin actions (publishing, price and stock changes, order status changes,
refunds, coupon and content changes, role changes) are recorded with who did them, when,
and what changed. Only admins can read the log.

Sections are added to this guide as they are built (Phase 5).
