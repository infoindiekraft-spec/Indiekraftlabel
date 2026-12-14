# Indiekraft build progress

Last updated: 2026-12-14 by Claude Code cloud session
Current phase: 1 — Research and design
Next task: P1.6 — Scaffold Next.js project
Repo approval: 2026-12-14, owner approved Phase 1 batch (P1.1 to P1.7): repo setup, commits, push. Owner chose to start in a local folder for now because GitHub could not be reached from the session; push once a GitHub repo is connected. Ask again before Phase 2.

## Phase status
| Phase | Status | Notes |
|---|---|---|
| 1 Research and design | in progress | |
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
| P1.6 | Route map; scaffold Next.js project, tooling, lint, test runners | in progress | create-next-app 16.5.1 into temp dir, merge into repo; add Vitest + Playwright; route stubs |
| P1.7 | Record implementation decisions | todo | |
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
| 2026-12-14 | WCAG contrast script on palette | First accent #9A5B3C failed AA on paper-2 (4.25:1); changed to #8A4F32 (5.8 / 5.2). All tokens now ≥ 4.5:1 |

## Decisions (defaults chosen)
- TypeScript pinned to 6.0.x: typescript-eslint 8.75 supports only <6.1 (TS 7.0.2 is latest).
- Rate limiting backed by Postgres (no extra service); swappable later.
- Interim visual direction (Fraunces + Inter, paper/ink/clay palette) until real brand assets arrive — Instagram unreachable.
- Started as a local git repo (branch `main`) — owner's choice while GitHub access from the session is broken.

## Owner input needed
- [ ] Create an empty private GitHub repo (e.g. `indiekraft-website`) and connect GitHub to Claude (claude.ai/connect-github) — blocks pushing; until then all work lives only in this cloud container and is lost if the session ends.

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
- [ ] Repo is local only; push to GitHub once connected.

## Phase reports
