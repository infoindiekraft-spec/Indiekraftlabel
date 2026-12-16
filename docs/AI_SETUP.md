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

To see the fallbacks, put a test command in a message to the mock: `[mock:fail]` (the
service is down), `[mock:timeout]`, `[mock:refuse]` (the model declines), `[mock:cutoff]`
(the answer is cut off) or `[mock:slow]` (12 seconds, to see "Still working on it").

## When something goes wrong

| What happens | What the customer sees |
|---|---|
| No provider or no database | No assistant buttons at all |
| Provider down, timeout, bad key, network | "The stylist / Help chat isn't available right now", other ways forward (browse and search; contact page and My orders) and **Try again** |
| The browser loses the connection | "We couldn't reach the assistant…" and **Try again** (the question is not retyped or shown twice) |
| No answer after 10 seconds | "Still working on it. This can take up to a minute." (the server gives up after 90 seconds) |
| The model declines | A short reply saying what the assistant can help with |
| The answer is cut off | A request to ask again in fewer words |
| 8 messages in a minute | A request to wait a minute (no Try again) |
| 150 messages in a day per person, or the store-wide daily limit | Today's limit reached, with the other ways forward |

Provider messages, error details and customer text are never shown or logged; the server log
records only which assistant failed and a reason such as `overloaded`. A question whose
answer failed is joined to the next one, so the model sees each question once.

## What the tests cover

- Provider adapter (unit): request shape, tools, safety fallbacks, effort, stop reasons,
  errors reduced to reasons without the provider's text, provider choice from env.
- Tool loop (unit): input checks, unknown tools, safe and hidden tool errors, step limit,
  refusals, cut-off answers, large results, mock labels and test commands, history tidying.
- Chat flow (integration, local database): storage without tool data, history, ownership of
  conversations, message checks, per-minute, daily and store-wide limits, outages, timeouts,
  refusals and cut-offs, the question after a failure.
- Stylist and Help tools (integration): real prices and stock, input checks, proposals only
  for the cart; order access (owner, browser, proof in the chat), the same answer for
  everyone else, guess limits, return eligibility, tickets.
- Browser (both widths): stylist cards and add to cart, Help order checks and tickets, and
  every fallback above for both assistants.
- Not covered: answers from the real model. Run a short manual check after setting
  `AI_API_KEY` (a product question, an order question as a guest, and a ticket).
