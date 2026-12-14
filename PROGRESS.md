# Indiekraft build progress

Last updated: 2026-12-14 by Claude Code cloud session
Current phase: 1 — Research and design (complete; awaiting owner approval for Phase 2)
Next task: P2.1 — Layout shell (needs owner approval for the Phase 2 batch)
Repo approval: 2026-12-14, owner approved Phase 1 batch (P1.1 to P1.7): repo setup, commits, push. Owner chose to start in a local folder for now because GitHub could not be reached from the session; push once a GitHub repo is connected. Ask again before Phase 2.

## Phase status
| Phase | Status | Notes |
|---|---|---|
| 1 Research and design | done | Brand not inspected (Instagram blocked); interim direction in use |
| 2 Frontend | todo | |
| 3 Database and auth | todo | |
| 4 E-commerce | todo | |
| 5 Admin | todo | |
| 6 AI assistants | todo | |
| 7 Shipping and communication | todo | |
| 8 QA and deployment | todo | |

## Tasks
| ID | Task | Status | Evidence / notes |
|---|---|---|---|
| P1.1 | Inspect existing project directory and repo state | done | No existing Indiekraft repo on GitHub (list_repos "kraft": none); working dir empty. New local repo at /home/user/indiekraft |
| P1.2 | Inspect brand references (Instagram); write docs/BRAND.md | done | Instagram NOT reachable (proxy 403 + DNS fail); nothing inspected. docs/BRAND.md records this and an interim direction with labelled placeholders |
| P1.3 | Visual identity and design system | done | docs/DESIGN_SYSTEM.md (interim tokens: colour, type, spacing, motion). Contrast verified by script |
| P1.4 | Architecture (ARCHITECTURE.md) | done | Stack versions checked on npm 2026-12-14 |
| P1.5 | Data model and ER diagram (DATABASE.md draft) | done | Draft; finalised with migrations in P3.2 |
| P1.6 | Route map; scaffold Next.js project, tooling, lint, test runners | done | Next 16.5.1 scaffold, tokens in app/globals.css, Vitest + Playwright configured, docs/ROUTES.md, .env.example. typecheck/lint/test/build/e2e all pass |
| P1.7 | Record implementation decisions | done | See Decisions |
| P2.1 | Layout shell: announcement bar, nav, footer, mobile nav | todo | |
| P2.2 | Hero with animations and reduced-motion support | todo | |
| P2.3 | Remaining homepage sections (data-driven) | todo | |
| P2.4 | Collection listing and collection page with filters and sort UI | todo | |
| P2.5 | Product page (gallery, zoom, selectors, size guide, PIN check UI) | todo | |
| P2.6 | Search, static/policy pages, cart drawer UI, responsive pass | todo | |
| P3.1 | Supabase setup, env config, clients | todo | |
| P3.2 | Migrations for all tables, indexes, triggers | todo | |
| P3.3 | RLS policies plus RLS tests | todo | |
| P3.4 | Auth flows | todo | |
| P3.5 | Account pages | todo | |
| P3.6 | Catalogue queries wired to storefront; dev seed data | todo | |
| P4.1 | Persistent cart with guest merge and server-side pricing | todo | |
| P4.2 | Wishlist and recently viewed | todo | |
| P4.3 | Coupons with abuse protection | todo | |
| P4.4 | Tax and shipping calculation | todo | |
| P4.5 | Checkout and order creation with stock reservation | todo | |
| P4.6 | Razorpay order creation, checkout, signature verification | todo | |
| P4.7 | Razorpay webhooks, idempotency, reconciliation, failure and retry | todo | |
| P4.8 | Order success / failed pages and order status machine | todo | |
| P5.1 | Admin guard (server + RLS) and layout | todo | |
| P5.2 | Dashboard overview and charts | todo | |
| P5.3 | Product CRUD with variants, pricing, publish | todo | |
| P5.4 | Image manager | todo | |
| P5.5 | Collections, inventory, coupons | todo | |
| P5.6 | Orders, customers, returns and cancellations | todo | |
| P5.7 | Content management and audit log | todo | |
| P6.1 | Provider-agnostic LLM client with tool calling, rate limits | todo | |
| P6.2 | Stylist tools and chat UI with product cards | todo | |
| P6.3 | Support assistant tools with ownership checks | todo | |
| P6.4 | Support ticket system and admin support view | todo | |
| P6.5 | Fallback behaviour and AI tests | todo | |
| P7.1 | Shipping interface, Shiprocket adapter, mock adapter | todo | |
| P7.2 | PIN serviceability, rates, estimates in PDP and checkout | todo | |
| P7.3 | Shipment creation, AWB, tracking page and status updates | todo | |
| P7.4 | Resend emails | todo | |
| P8.1 | Typecheck, lint, build all clean | todo | |
| P8.2 | Unit and integration tests | todo | |
| P8.3 | Playwright journeys A to F | todo | |
| P8.4 | Performance, accessibility, SEO audit and fixes | todo | |
| P8.5 | Complete all documentation | todo | |
| P8.6 | Vercel deployment (owner approval and real credentials only) | todo | |
| P8.7 | Final report | todo | |

## In progress right now
None.

## Verification log
| Date | Command / check | Result |
|---|---|---|
| 2026-12-14 | `ls -la /home/user`; GitHub repo search for "kraft" | Empty directory; no existing repo |
| 2026-12-14 | `curl https://www.instagram.com/indiekraftlabel/` and web fetch | Blocked: proxy 403, DNS ENOTFOUND. Brand not inspected |
| 2026-12-14 | `npm run typecheck` | First run failed: `LayoutProps` not found (Next generates it). Script changed to `next typegen && tsc --noEmit`; passes |
| 2026-12-14 | `npm run test` | First run: 1 failed — formatINR gave `₹1,999.5`. Fixed formatter (0 or 2 decimals); 4/4 pass |
| 2026-12-14 | `npm run lint` | Pass, no warnings |
| 2026-12-14 | `npm run build` | Pass (Next 16.5.1, `/` static) |
| 2026-12-14 | `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/opt/pw-browsers/chromium npm run test:e2e` | 2/2 pass (desktop, Pixel 7). Without the env var it fails here: Playwright 1.66 expects browser build 1259, container has 1243 |
| 2026-12-14 | add_repo push access for infoindiekraft-spec/Indiekraftlabel; `git ls-remote` | Push refused (no push access); repo exists, public, empty |
| 2026-12-14 | WCAG contrast script on palette | First accent #9A5B3C failed AA on paper-2 (4.25:1); changed to #8A4F32 (5.8 / 5.2). All tokens now ≥ 4.5:1 |

## Decisions (defaults chosen)
- Next.js 16.5.1 with the scaffold defaults `cacheComponents` and `partialPrefetching` on; caching via `"use cache"` + `cacheTag` (Next docs bundled in node_modules/next/dist/docs).
- Tailwind v4 through the `@tailwindcss/turbopack` loader (scaffold default, no PostCSS config).
- Fonts: Fraunces (display) + Inter (UI) via next/font — interim until brand fonts are known.
- Folder layout per ARCHITECTURE.md; `database/` is the only layer that queries tables.
- Money as integer paise everywhere; `lib/money.ts` formats (whole rupees with no decimals, otherwise 2).
- Playwright runs desktop Chrome + Pixel 7 projects against `npm run start` on port 3100; `PLAYWRIGHT_CHROMIUM_EXECUTABLE` optionally points at a preinstalled browser.
- Kept the `AGENTS.md` that Next generates (it re-creates it on `next dev`).
- TypeScript pinned to 6.0.x: typescript-eslint 8.75 supports only <6.1 (TS 7.0.2 is latest).
- Rate limiting backed by Postgres (no extra service); swappable later.
- Interim visual direction (Fraunces + Inter, paper/ink/clay palette) until real brand assets arrive — Instagram unreachable.
- Started as a local git repo (branch `main`) — owner's choice while GitHub access from the session is broken.

## Owner input needed
- [ ] Give Claude push access to https://github.com/infoindiekraft-spec/Indiekraftlabel (owner chose it 2026-12-14; it is public and empty). GitHub refused push access: connect the account that owns the repo at claude.ai/connect-github and install the Claude GitHub App on it. Blocks pushing; until then work exists only in this cloud container.

- [ ] Brand assets: logo (SVG), colours, fonts, campaign and product photos, categories, brand story, contact details — site uses labelled placeholders until then.

## Credentials status
| Service | Status (missing / test / live) | Adapter in use |
|---|---|---|
| Supabase | missing | — |
| Razorpay | missing | — |
| AI provider | missing | — |
| Resend | missing | — |
| Shiprocket | missing | — |
| Google OAuth | missing | — |

## Known issues and TODO
- [ ] Repo is local only; remote `origin` = infoindiekraft-spec/Indiekraftlabel is set, push pending access. Note: the repo is public, so pushed code will be visible to anyone.

## Phase reports
### Phase 1 report (2026-12-14)
**Implemented:** repo and progress tracking; brand notes (Instagram could not be reached, so nothing real was inspected; interim direction documented); design system tokens with checked contrast; architecture; database draft with ER diagram; route map; Next.js 16.5 project with Tailwind v4, Motion, GSAP, Supabase clients, Zod, Vitest and Playwright; INR money helper with tests; temporary home page.
**Files:** PROGRESS.md, README.md, ARCHITECTURE.md, DATABASE.md, docs/BRAND.md, docs/DESIGN_SYSTEM.md, docs/ROUTES.md, .env.example, .gitignore, package.json, next.config.ts, tsconfig.json, eslint.config.mjs, vitest.config.mts, playwright.config.ts, app/layout.tsx, app/page.tsx, app/globals.css, lib/money.ts, tests/unit/money.test.ts, tests/e2e/smoke.spec.ts.
**Tests:** typecheck, lint, 4 unit tests, production build, 2 e2e tests — all passing (see Verification log).
**Errors fixed:** accent colour failed AA contrast on cards; `tsc` lacked Next's generated route types; INR formatter printed `₹1,999.5`; Playwright browser version mismatch in this container.
**Needed from owner:** GitHub repo + connection (work is local only); brand assets and details; approval to start Phase 2.
