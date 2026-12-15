# AI assistants: setup

The store has two assistants: the **Stylist** (product advice, P6.2) and **Help** (orders and
support, P6.3). Both run only on the server, answer only from real store data through fixed
tools, and show a friendly fallback whenever the AI service is not configured or fails.

## Turn them on (Vercel)

1. Create an API key in the Claude Console (console.anthropic.com). Set a monthly spend
   limit there too.
2. In the Vercel project, Settings > Environment Variables, add:
   - `AI_PROVIDER` = `anthropic`
   - `AI_API_KEY` = your key (never paste it in chat, email or the code)
   - optional `AI_MODEL` (default `claude-opus-5-5`), `AI_EFFORT` (`low` to `max`),
     `AI_DAILY_LIMIT` (messages the whole store answers per day, default 2,000).
3. Redeploy. The "Ask the stylist" button appears on collection, product and search pages,
   and the "Help" button on every store page except checkout (and on the contact page), only
   when a provider and the database are configured. The pages are built with these
   variables, so changes need a new deployment.
4. For Help's escalation options, set the store's support email and WhatsApp number in the
   environment variables (`SUPPORT_EMAIL`, `SUPPORT_WHATSAPP`); until then Help offers the
   contact page and support tickets.

## Limits and data

- Messages up to 1,000 characters; 8 a minute and 150 a day per person (signed-in account,
  or network address for guests); the store-wide daily limit above.
- Conversations are stored in `ai_conversations` / `ai_messages` with only which tools ran,
  never what they looked up. `purge_ai_conversations(days)` deletes idle conversations; the
  retention period belongs in the privacy policy.
- The Stylist never adds to the cart by itself: it shows a card, and the customer taps
  **Add to cart** to confirm.
- Help shows an order only to its signed-in owner, the browser that placed it, or a guest who
  gives the order number with the email or phone used on it (5 tries an hour). It explains
  the published return policy and checks an order against the return window set in
  Admin > Settings. It cannot cancel, refund or change orders: it opens a support ticket
  instead (5 a day per person), linked to the chat for the team.

## Development and tests

`AI_PROVIDER=mock` gives labelled `[TEST/MOCK]` replies that still use the real tools and
data (ignored on a Vercel production deployment). Build and start with it set, e.g.
`AI_PROVIDER=mock npm run build && npm run start`. Playwright sets it for its server.
