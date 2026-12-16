# Email setup (P7.4)

Indiekraft sends two kinds of email:

| Sent by | Emails |
|---|---|
| The store, through **Resend** | Order confirmed; shipped; out for delivery; delivered; support request received; the team's reply to a request; newsletter sign-up confirmation (with an unsubscribe link) |
| **Supabase Auth**, through its SMTP setting | Confirm your account; reset your password; confirm a new email address; your password was changed |

Without a Resend key nothing reaches a real inbox. In development (`EMAIL_PROVIDER=mock`) the
store's emails go to the local test inbox at http://127.0.0.1:54324 (Mailpit, part of the local
Supabase stack) with subjects starting `[TEST/MOCK]`. The mock is ignored on a Vercel
production deployment.

## 1. Resend account and domain

1. Create an account at resend.com.
2. **Domains › Add domain**: use a subdomain you own, for example `mail.yourdomain.in`.
   Add the DNS records Resend shows (SPF and DKIM; DMARC recommended) at your DNS provider
   and wait until Resend says **Verified**. Until then Resend refuses to send from it.
3. **API Keys › Create API key**: permission "Sending access", restricted to that domain.
   It starts with `re_`. Do not paste it in chat or commit it.

## 2. Vercel environment variables

| Variable | Example | Notes |
|---|---|---|
| `RESEND_API_KEY` | `re_…` | Secret. Production (and Preview if you want previews to send real email). |
| `EMAIL_FROM` | `Indiekraft <orders@mail.yourdomain.in>` | Must be on the verified domain. |
| `SUPPORT_EMAIL` | `help@yourdomain.in` | Reply-To on every email, and shown on the contact page. Customers' replies go here. |
| `NEXT_PUBLIC_SITE_URL` | `https://yourdomain.in` | Links in emails use it. |
| `CRON_SECRET` | random 32+ characters | Already used by the other daily jobs; the email backstop uses it too. |

Leave `EMAIL_PROVIDER` unset in production.

## 3. Password and account emails (Supabase Auth)

Supabase's built-in sender is heavily rate limited and meant for testing. In the hosted project:

1. **Authentication › Emails › SMTP Settings**: enable custom SMTP with
   host `smtp.resend.com`, port `465`, username `resend`, password = a Resend API key (a second
   key for this is fine), sender email = the same address as `EMAIL_FROM`, sender name
   `Indiekraft`.
2. **Authentication › Emails › Templates**: paste the HTML from `supabase/templates/`
   (`confirmation.html`, `recovery.html`, `email_change.html`) and set the subjects from
   `supabase/config.jsonc`. Enable the **Password changed** notification and paste
   `password_changed_notification.html`.
3. **Authentication › URL Configuration**: Site URL = your domain; add
   `https://yourdomain.in/auth/confirm` to the redirect URLs.

## How sending works

- Database triggers queue an email in `email_outbox` in the same transaction as the change
  (order paid, order status moved, ticket opened, staff reply, newsletter sign-up), so an email
  is never sent for a change that rolled back.
- Right after the request that queued it, the server sends it (`after()`), and a daily cron
  (`/api/cron/send-emails`, 05:29 UTC) sends anything left. Each email is sent once: claimed
  before sending, and its outbox id is Resend's idempotency key.
- A temporary failure (Resend down, rate limit, refused key) is retried with growing gaps, up
  to five attempts. Emails still unsent after two days are dropped. A bad address is not retried.
- When a courier update moves an order through several steps at once, only the latest unsent
  shipping email goes out.
- Staff see each order's emails (sent, waiting, not sent and why) on the admin order page.

## Checking it

1. With the keys set, place a test order with your own email (Razorpay test mode).
2. The order confirmation should arrive within a minute; the admin order page shows it as sent.
3. Sign up for the newsletter, confirm from the email, then use the unsubscribe link.
4. Use **Forgot password** on the sign-in page and reset your password; the "password changed"
   notice should follow.
5. In Resend › Emails, check delivery status; nothing should be bouncing.
