# Indiekraft design system (interim)

All values live as CSS variables in `app/globals.css` and are exposed to Tailwind as theme
tokens. Change a token there to restyle the whole site. These are **interim** choices
(see `docs/BRAND.md`) until real brand guidelines arrive.

## Colour

| Token | Value | Use |
|---|---|---|
| `--color-paper` | `#F5F2EC` | Page background |
| `--color-paper-2` | `#EAE5DC` | Cards, image placeholders, section bands |
| `--color-ink` | `#141414` | Primary text, primary buttons |
| `--color-ink-2` | `#5C5852` | Secondary text |
| `--color-line` | `#D6D0C4` | Hairlines, borders |
| `--color-clay` | `#8A4F32` | Single accent: sale price, focus, small highlights |
| `--color-success` | `#2F6B47` | In stock, success states |
| `--color-danger` | `#A3322A` | Errors, out of stock |

Text contrast (WCAG, checked with a script): ink 16.5:1, ink-2 6.3:1, clay 5.8:1, success 5.7:1, danger 6.2:1 on paper; all stay above 4.5:1 on paper-2 (lowest: clay 5.2:1).

## Typography

- Display: **Fraunces** (variable serif, via `next/font/google`). Wordmark, hero, section titles.
- Sans: **Inter** (via `next/font/google`). UI, body, prices.
- Scale (fluid, `clamp`): `display-xl` 3.5rem→11rem, `display-l` 2.5rem→6rem,
  `display-m` 2rem→3.5rem, `title` 1.25rem→1.5rem, `body` 1rem, `small` 0.875rem,
  `micro` 0.75rem (uppercase, +0.12em tracking for labels and nav).

## Spacing and layout

- 4px base unit (Tailwind default).
- Page gutter: 16px mobile, 24px tablet, 40px desktop.
- Section rhythm: 96px mobile, 160px desktop.
- Grid: 4 columns mobile, 8 tablet, 12 desktop; asymmetric editorial spans
  (e.g. 7/5, 5/4/3).
- Max content width 1600px; campaign imagery is full-bleed.
- Corners: 0 for imagery and buttons (sharp, editorial); 2px for inputs.

## Motion

| Token | Value | Use |
|---|---|---|
| `--ease-out` | `cubic-bezier(0.22, 1, 0.36, 1)` | Reveals, drawers |
| `--ease-in-out` | `cubic-bezier(0.65, 0, 0.35, 1)` | Page and image transitions |
| `--dur-fast` | 160ms | Hovers, focus |
| `--dur-base` | 320ms | Drawers, modals |
| `--dur-slow` | 900ms | Hero and headline reveals |

Rules:
- Animate only `transform` and `opacity` (no layout shift).
- `prefers-reduced-motion: reduce` turns reveals into instant fades and disables
  parallax, zoom and scroll-scrubbing.
- Below 768px: no parallax, shorter staggers, no horizontal scroll-jacking.
- Hero reveal: headline split by line/word, 60ms stagger; image scale 1.08 → 1 over 1.6s.

## Components (to build in Phase 2)

Button (primary ink, secondary outline, text link with underline grow), product card
(hover image swap, quick add), size/colour chips, drawer, sheet (mobile filters), modal,
input, select, accordion, toast, badge (New, Sale, Sold out).
