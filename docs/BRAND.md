# Indiekraft brand notes

## What was actually inspected

**Nothing from the real brand yet.** On 2026-12-14 the build session tried to open
`https://www.instagram.com/indiekraftlabel/`. The session's network does not allow that host
(proxy refused, HTTP 403; DNS lookup also failed through the fetch tool). Instagram also normally
requires a login to view profiles, so even with network access it may not be readable.

No logo, typography, colours, photography, product categories, campaigns or positioning
were observed. Nothing in this file describes the real Indiekraft brand.

## Interim visual direction (temporary, to be replaced)

This is a neutral working direction so the build can continue. It is designed to be
swapped out through design tokens (see `docs/DESIGN_SYSTEM.md`) without touching components.

- **Mood:** quiet, editorial, premium Indian menswear. Lots of space, large type,
  photography-led. No gradients, no glassmorphism, no SaaS look.
- **Palette:** warm off-white paper, near-black ink, one muted earth accent (clay).
  Colour mostly comes from photography.
- **Type:** a high-contrast serif display face for headlines and the wordmark, a clean
  grotesque sans for UI and body text.
- **Wordmark:** the word INDIEKRAFT set in the display face, letter-spaced. This is
  a **typographic placeholder, not the Indiekraft logo**.
- **Photography:** full-bleed editorial crops, asymmetric grids, generous margins.

## Placeholders

All stand-in imagery lives in `/public/placeholders/` and is visibly labelled
"REPLACE WITH INDIEKRAFT ASSET". Placeholders are plain generated graphics, never stock photos
presented as Indiekraft products.

## Needed from the owner

- Logo files (SVG preferred) and any wordmark or monogram usage rules
- Brand colours and fonts, if defined
- Campaign and product photography (high resolution)
- Product categories and collection names
- Short brand story / positioning text
- Instagram, WhatsApp and support contact details to show on the site
