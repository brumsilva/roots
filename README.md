# Roots Café Club

Loyalty cards and café management for Roots, Drury Street, Dublin.

- **Customers** (`/app`): join, the club card with its QR code, stamps for coffee, bowls and
  sandwiches, rewards, offers, the menu, notifications and their own data.
- **Counter** (`/staff/counter`): scan a card, add stamps, redeem rewards, tasks and stock.
- **Panel** (`/staff`): overview, customers, loyalty rules, notifications, offers, products,
  stock, team, activity and, for the owner, settings.

Next.js 16 (App Router, Cache Components), React 19, TypeScript, Tailwind v4 with the Bramble
tokens, and Postgres (Supabase used only as a database).

## Docs

| | |
|---|---|
| Technical spec (`INV-`, `API-`, `SEC-`, `UI-`, `AG-` ids) | `docs/spec.md` |
| Approved design | `design-handoff/` |
| Plan and every intentional deviation | `docs/implementation-plan.md` |
| Design system as built | `docs/design-system.md` |
| Free preview deploy | `docs/deploy-free-preview.md` |
| Rules for coding agents | `AGENTS.md` |

## Run it locally

Needs Node 24 (`.nvmrc`) and Docker.

```bash
npm install
cp .env.example .env.local     # fill DATABASE_URL, SESSION_SECRET, STAFF_EMAIL, STAFF_PASSWORD
npm run db:start               # Postgres 17 on port 55422, with the migrations applied
npm run dev
```

The first owner is created the first time `STAFF_EMAIL` signs in at `/staff/login`. Invite the
rest of the team from Team.

## Checks

```bash
npm run lint
npm run typecheck
npm run format:check
npm test          # node:test on a throwaway database per run
npm run test:e2e  # Playwright + axe against a production build on its own database
npm run build
```

CI runs all of them on every pull request (`.github/workflows/ci.yml`).

## Things that need accounts

Apple Wallet, Google Wallet, iPhone push and email are built but stay off until their keys are
set (`.env.example`). Without them nothing is sent and nothing breaks: the work waits in its queue.
