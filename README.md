# Indiekraft

Men's fashion e-commerce platform for Indiekraft: Next.js storefront, Supabase backend,
Razorpay payments, AI stylist and support assistants, and an admin dashboard.

**Status:** early build. See [`PROGRESS.md`](PROGRESS.md) for exactly what is done.

## Requirements

- Node.js 20.9 or newer (developed on Node 22)
- npm

## Run locally

```bash
npm install
cp .env.example .env.local   # fill in values as each phase needs them
npm run dev                  # http://localhost:3000
```

Without Supabase settings the store runs on labelled in-code sample data, and accounts show
"not available yet".

### Local database (Supabase, needs Docker)

```bash
npm run db:start             # Supabase local stack (Postgres, Auth, Mailpit at :54324)
npx supabase status -o env   # copy API_URL, ANON_KEY, SERVICE_ROLE_KEY into .env.local
npm run db:reset             # apply migrations + supabase/seed.sql (sample data, marked is_sample)
npm run db:test              # pgTAP schema and RLS tests
npm run db:types             # regenerate types/database.ts after a migration
npm run db:seed:generate     # rebuild seed.sql from database/catalogue/sample-data.ts
```

## Checks

```bash
npm run typecheck   # generates Next route types, then tsc
npm run lint
npm run test        # Vitest unit and integration tests
npm run build
npm run test:e2e    # Playwright (runs against `npm run start`; build first)
                    # auth/account e2e and catalogue parity tests need the local database
```

## Documentation

- [`PROGRESS.md`](PROGRESS.md): build status, decisions, open questions
- [`ARCHITECTURE.md`](ARCHITECTURE.md): system design and folder layout
- [`DATABASE.md`](DATABASE.md): data model and ER diagram
- [`docs/BRAND.md`](docs/BRAND.md): brand notes and what is still needed
- [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md): design tokens
- [`docs/ROUTES.md`](docs/ROUTES.md): route map

Setup guides for Supabase, Razorpay, AI, email, shipping and deployment are added as each
phase is built. AI assistants: [docs/AI_SETUP.md](docs/AI_SETUP.md).
