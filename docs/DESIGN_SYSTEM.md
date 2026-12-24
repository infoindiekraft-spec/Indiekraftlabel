# Indiekraft design system (interim)

All values live as CSS variables in `app/globals.css` and are exposed to Tailwind as theme
tokens. Change a token there to restyle the whole site. These are **interim** choices
(see `docs/BRAND.md`) until real brand guidelines arrive.

## Colour

| Token | Value | Use |
|---|---|---|
| `--color-paper` | `#FBF7EE` | Page background (the logo's cream ground) |
| `--color-paper-2` | `#F0F1E1` | Cards, section bands (a pale tint of the logo's sage) |
| `--color-ink` | `#1A1A17` | Primary text, primary buttons (the logo's script) |
| `--color-ink-2` | `#57554C` | Secondary text |
| `--color-line` | `#DCD8C6` | Hairlines, borders |
| `--color-olive` | `#4E5D24` | Accent and primary buttons: sale price, focus, CTAs (logo sage, darkened for text) |
| `--color-marigold` | `#FDC94F` | Brand fill from the logo's watercolour splash: announcement bar; ink text only |
| `--color-sage` | `#B4C27A` | Brand fill from the logo's brush stroke; ink text only |
| `--color-marigold-soft` | `#FEF3D4` | Soft marigold band (newsletter); ink and ink-2 text |
| `--color-success` | `#2F6B47` | In stock, success states |
| `--color-danger` | `#A3322A` | Errors, out of stock |

Palette taken from the Indiekraft logo (2026-12-17): black signature script, marigold splash, sage stroke, cream ground.
Text contrast (WCAG, checked with a script): ink 16.3:1, ink-2 7.0:1, olive 6.7:1, success 5.9:1, danger 6.4:1 on paper; on paper-2 the lowest is success 5.5:1. Ink on marigold 11.3:1; paper on olive 6.7:1. Marigold and sage are never used as text colours.

## Typography

- Display: **Lora** (serif, via `next/font/google`), the typeface of the logo's "Comfort Elevated" tagline. Hero and section titles. The brand name is always the traced logo (`components/layout/logo.tsx`), never set in a font.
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
