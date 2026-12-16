# Shipping setup (Shiprocket)

Indiekraft talks to shipping through one interface (`services/shipping`). Shiprocket is the first
adapter. Without Shiprocket values the store shows no delivery estimates; in development a
clearly labelled TEST/MOCK adapter can stand in.

## What you need from Shiprocket

1. A Shiprocket account with KYC done and a shipping plan (serviceability fails with
   "Plan ID not found" without one).
2. A pickup address saved in Shiprocket (Settings › Pickup Addresses). Note its **nickname** and
   **PIN code**.
3. An **API user** (Settings › API › Configure › Create an API User). Use a separate email from
   your main login. Shiprocket's API only accepts the API user's email and password.

## Environment variables (Vercel › Project › Settings › Environment Variables)

Never paste these in chat or commit them.

| Variable | Example | Meaning |
|---|---|---|
| `SHIPROCKET_EMAIL` | api@yourdomain.in | API user email |
| `SHIPROCKET_PASSWORD` | (secret) | API user password |
| `SHIPROCKET_PICKUP_LOCATION` | Primary | Pickup address nickname, exactly as in Shiprocket |
| `SHIPPING_PICKUP_PINCODE` | 400001 | PIN code of that pickup address |
| `SHIPPING_ITEM_WEIGHT_GRAMS` | (yours) | Packed weight of one item, in grams |
| `SHIPPING_PARCEL_CM` | (yours) | Your shipping box, length x breadth x height in cm, e.g. `30x25x5` |

Weight and box size decide the courier rate, so use your real packed values: we do not guess
them. Shiprocket is used only when all six are set. Redeploy after changing them.

`SHIPPING_PROVIDER=mock` (development only, ignored on production deployments) turns on the
TEST/MOCK adapter when Shiprocket is not configured. It books nothing, quotes no prices, treats
PIN 999999 as unserviceable, and its couriers, AWBs and tracking all say "TEST/MOCK".

## How the adapter behaves

- Logs in once, reuses the token for up to a day per server instance, and logs in again once if
  Shiprocket refuses it.
- Reads (serviceability, tracking) retry once on a Shiprocket outage; creating orders, assigning
  AWBs, pickups and cancellations are never retried automatically, so nothing is booked twice.
- Errors are reduced to a reason (bad credentials, rate limited, rejected, not found,
  unavailable). Shiprocket's own messages are not shown to customers or logged, because they can
  repeat addresses and phone numbers.
- Too many requests: Shiprocket answers 429 and asks for a 60-second wait.

## How this was built and what is not yet verified

Shiprocket's documentation site could not be reached from the build environment. The adapter
follows the request and response types of Shiprocket's API v1 OpenAPI spec as published in the
Shiprocket-generated TypeScript SDK (`@gvchaudhary22/shiprocket-sdk` 0.1.1, "generated from the
Shiprocket API v1 OpenAPI spec"), base URL `https://apiv2.shiprocket.in/v1/external`. It is
covered by contract tests with a fake server (`tests/unit/shipping.test.ts`) but has **not** been
run against a live Shiprocket account. After adding the variables, check once in test: a PIN
check on a product page (P7.2), then one shipment created from the admin (P7.3), and compare
with the Shiprocket panel.

Status mapping goes by Shiprocket's status labels (for example "IN TRANSIT", "RTO DELIVERED"),
since the numeric status list was not available. Labels with no clear match (such as "Delayed")
leave the stored status unchanged.

## What customers see (P7.2)

- **Product page › Check delivery:** "Delivers to 560001. Estimated delivery by Tue, 22 Dec."
  plus your shipping charge from Admin › Settings, or "Sorry, we can't deliver to … yet." The
  last PIN code checked is remembered on the device.
- **Checkout:** the estimate appears under the delivery address (saved or typed) and updates as
  the PIN code changes. A PIN code no courier serves blocks the order, in the browser and again on
  the server.
- **Which date:** Shiprocket's recommended courier (the one a shipment gets when staff don't pick
  one); if none is recommended, the slowest quote, so the date is not optimistic.
- **Prices:** customers pay your shipping fee from Admin › Settings, not Shiprocket's rate.
- **When Shiprocket can't be reached:** customers see "We couldn't check delivery just now" on the
  product page; checkout shows nothing and still takes the order. Answers are kept for 30 minutes
  per PIN code, and each visitor can check 30 times in 10 minutes.
- Answers from the TEST/MOCK adapter carry a TEST/MOCK badge.

## Shipments, tracking and status updates (P7.3)

**Booking (Admin › Orders › an order › Courier):** "Book courier" creates the Shiprocket order
(with our order number), assigns Shiprocket's recommended courier and AWB, and requests pickup.
Each step is saved before the next. If one fails (wallet empty, address refused, Shiprocket down),
the panel says which step stopped and why, and **Continue booking** carries on from there; steps
already done are never repeated. **Cancel shipment…** works until the parcel is picked up and
leaves the order unchanged, so you can book again. Manual tracking (courier, AWB, link) is still
there for parcels sent outside Shiprocket, and steps aside while a courier shipment is live.

**Status updates:** the order follows the parcel. Picked up / in transit → Shipped, out for
delivery → Out for delivery, delivered → Delivered, each noted "Courier update" in the order
history. Updates never move a shipment backwards. Failed delivery attempts and returns to origin
(RTO) are flagged on the order for staff; nothing is cancelled or refunded automatically.

**Webhook (set this up in Shiprocket):**
1. Choose a random token of 16+ characters and set it in Vercel as `SHIPROCKET_WEBHOOK_TOKEN`.
2. In Shiprocket › Settings › API › Webhooks, add the URL
   `https://<your domain>/api/webhooks/courier-updates` with the same token, and enable it.
   The path avoids the word "shiprocket", which Shiprocket is reported to refuse in webhook URLs.
3. Shiprocket sends the token in the `x-api-key` header; anything else is refused (401).

The webhook format and header are taken from Shiprocket's published webhook type and common
practice, not checked against a live account: confirm the first real update arrives (the order's
Courier panel shows "Updated" times and courier scans).

**Daily sync:** `/api/cron/sync-shipments` (Vercel Cron, daily at 04:43 UTC, `CRON_SECRET`) reads
tracking for up to 40 live shipments in case a webhook was missed. Staff can also press
**Refresh tracking** on an order at any time.

**Customers:** `/track` (footer "Track your order"): order number plus the email or mobile number
used at checkout; 10 lookups an hour per person; every mismatch gets the same answer. The browser
that placed the order and the signed-in owner can open `/track/<order number>` directly (linked
from Account › Orders). The page shows the status, expected date, a progress bar, courier scans and
the courier's own tracking link. Test shipments carry a TEST/MOCK badge and never link to a courier.
