# GD Auctions — Architecture

> Technical reference. The academic overview (in Albanian) is in [README.md](./README.md).

## 1. Overview

GD Auctions is a single **Next.js 16 (App Router)** application in [`aplikacioni/`](./aplikacioni). It renders
pages on the server, exposes a small set of JSON route handlers for latency-sensitive actions (bids, Buy Now,
uploads, file downloads, cron) and uses **Server Actions** for all form workflows. Data lives in a dedicated
**Neon PostgreSQL** database accessed through **Drizzle ORM**. It is deployed to **Vercel** (region `fra1`,
Frankfurt, close to the German market).

```
Browser / installed PWA
  │  HTML (SSR, never cached)        JSON (no-store)          static assets (cached by SW)
  ▼
Next.js on Vercel (fra1)
  ├─ src/proxy.ts            optimistic redirect for signed-out users (not a security boundary)
  ├─ src/app/**/page.tsx     server components: read session → authorise → query → render
  ├─ src/lib/actions/*       server actions (forms): validate (zod) → authorise → service call
  ├─ src/app/api/*           route handlers: bids, buy-now, uploads, files, cron
  └─ src/lib/services/*      business logic (listings, search, messaging, notifications, fraud …)
       src/lib/auctions/*    auction engine (transactions + row locks) and pure rules
  ▼
Neon PostgreSQL (WebSocket driver, interactive transactions)      Vercel Blob (public listing photos)
  35 tables · CHECK constraints · triggers (immutable bids, append-only audit log)
  ▲
GitHub Actions (every 10 min) + Vercel Cron (daily) → GET /api/cron/close-auctions (Bearer CRON_SECRET)
```

## 2. Technology choices

| Concern | Choice | Why |
|---|---|---|
| Framework | Next.js 16, React 19, TypeScript | One codebase for UI and server logic; server components keep secrets and queries on the server. |
| Styling | Tailwind CSS 4, Lucide icons | Consistent design tokens (charcoal / white / G&D yellow), no runtime CSS-in-JS. |
| Database | Neon PostgreSQL | Managed Postgres with branching; serverless-friendly. Separate project from RideShare. |
| ORM | Drizzle ORM + drizzle-kit | SQL-close, typed schema, plain SQL migrations that can also hold triggers. |
| DB driver | `@neondatabase/serverless` over WebSocket | Needed for **interactive transactions** with `SELECT … FOR UPDATE` (the HTTP driver cannot hold a lock across statements). |
| Auth | Own session system (scrypt + opaque session tokens) | Email/password for companies, server-side sessions that can be revoked; no third-party dependency. |
| Validation | zod 4 | Same schemas for server actions and API routes. |
| Storage | Vercel Blob (photos), Postgres `bytea` (private documents) | Photos are public and benefit from a CDN; private documents must never get a public URL. |
| Email | Resend via an outbox table | Emails are queued in the same transaction as the event and delivered by the cron job. |
| Tests | Vitest (unit + integration on real Postgres), Playwright (e2e desktop + mobile) | Concurrency can only be proven against a real database. |

## 3. Source layout (`aplikacioni/`)

```
src/
  app/                     routes (24 user-facing pages + admin area + API)
    api/auctions/[id]/     GET state · POST bids · POST buy-now
    api/listings/[id]/     POST images · POST documents
    api/files/[id]/        GET (authorised download of private files)
    api/cron/close-auctions/
  components/              server UI components; components/client/* are client components
  lib/
    auctions/rules.ts      pure functions: validation, minimum bid, anti-sniping, outcome, phase
    auctions/engine.ts     transactional engine: placeBid, buyNow, closeAuction, decisions
    auth/                  password hashing, sessions, guards (requireRole, requireCompany …)
    actions/               server actions grouped by role (seller, buyer, admin, account, auth)
    services/              listings, search, messaging, notifications, email, storage, fraud, vies …
    db/schema.ts           Drizzle schema (single source of truth for tables and constraints)
    i18n/                  de.ts (default) and en.ts dictionaries, plural-aware formatter
database/
  migrations/              0000–0004 SQL migrations (+ drizzle meta)
  seed.ts                  demo companies, users, 13 machines, auctions, bids, messages
scripts/                   service worker build, icons, screenshots, smoke test, e2e purge
tests/                     unit/, integration/, e2e/
```

## 4. Request flow and authorisation

1. `src/proxy.ts` redirects requests to private areas without a session cookie to `/login`. This is only a
   UX shortcut.
2. Every page, server action and route handler calls `getSession()` and a guard from
   `src/lib/auth/guards.ts` (`requireRole("SELLER")`, `requireAdmin()` …). Ownership is checked in the query
   itself (`where seller_company_id = session.company.id`), so changing an ID in the URL or a hidden form field
   cannot reach another company's data.
3. State-changing JSON routes additionally check the `Origin` header (`isSameOrigin`) as CSRF protection;
   server actions get Next.js' built-in origin check. Session cookies are `HttpOnly`, `SameSite=Lax` and
   `Secure` in production.

## 5. Auction engine

The engine (`src/lib/auctions/engine.ts`) runs every bid in **one database transaction**:

1. `SELECT … FROM auctions WHERE id = $1 FOR UPDATE` — concurrent bids on the same auction queue here.
2. Idempotency check (`bids.idempotency_key`): a double click or network retry returns the original bid.
3. Load bidder company, read the server clock with `clock_timestamp()`.
4. `validateBid()` (pure function): auction active and started, not ended, listing active, bidder is a verified
   BUYER and not the seller, amount ≥ minimum (start price or current + increment), not already leading.
5. Anti-sniping: if the bid arrives within the configured window (default 120 s) before the end, the end is
   moved to `now + extension` (default 120 s).
6. Insert the immutable bid, update the auction's denormalised price/leader/counters, auto-watch, and queue
   notifications (NEW_BID to the seller, OUTBID to the previous leader, RESERVE_REACHED) — all in the same
   transaction, so a rolled-back bid never notifies anyone.

Money is stored as `numeric(14,2)` and handled in application code as **integer cents** (`src/lib/money.ts`),
so no floating-point arithmetic touches prices.

**Closing** is done by `closeExpiredAuctions()`, which locks each expired auction, determines the outcome
(`NO_BIDS`, `RESERVE_MET`, `RESERVE_NOT_MET`), and notifies seller and bidders. A sale is never completed
automatically: the seller records a decision (accept / decline) and only an accepted result creates a
`transactions` row with status `PENDING_AGREEMENT` and discloses contact details. Closing is triggered by:

- GitHub Actions workflow `.github/workflows/close-auctions.yml` every 10 minutes,
- Vercel Cron once a day (Hobby plan limit), and
- an opportunistic, throttled sweep after home/marketplace page renders.

Bids are rejected after `ends_at` regardless of whether the closing job has run yet.

**Fixed-price purchases** use `purchase_requests` and `reservations`. A partial unique index allows only one
`ACTIVE` reservation per machine, so two buyers can never reserve the same machine, even if the seller accepts
two requests simultaneously.

## 6. Internationalisation

German is the default interface language; English is available via the EN/DE switch (stored in a cookie and
on the user). All strings live in `src/lib/i18n/de.ts` / `en.ts`; dates are shown in `Europe/Berlin`, while
all timestamps are stored as UTC `timestamptz`. Adding a language means adding one dictionary file.

## 7. PWA

- `src/app/manifest.ts` — name, icons (192/512, maskable), standalone display, theme colour.
- `scripts/sw.template.js` → `public/sw.js` (built with a version stamp before `dev` and `build`).
  - HTML navigations and `/api/*` are **network-only** (session data and live prices are never cached);
    offline navigations show `public/offline.html`.
  - POST requests are not intercepted, so a bid can never be queued offline.
  - Only static, public assets are cached (cache-first, bounded to 150 entries).
  - Updates are not activated silently: the page shows an "update available" prompt (`SKIP_WAITING`) and
    reloads only after the user clicks it (never on the first install).
- iOS: `apple-mobile-web-app-status-bar-style: default`, so the installed app starts below the status bar;
  header, offline banner and tab bar also pad with `env(safe-area-inset-*)` (notch, Dynamic Island, landscape).
- `components/client/online.tsx` shows an offline banner and disables the bid form while offline.
- Phones get a bottom tab bar (`components/client/tab-bar.tsx`) and the machine page puts the bid/purchase
  panel directly under the gallery.

## 8. Deployment

| Item | Value |
|---|---|
| Vercel project | `gd-auctions`, root directory `aplikacioni`, framework Next.js, Node 24, region `fra1` |
| Deploys | connected to GitHub: every push to `main` deploys to production, other branches get preview URLs |
| Production URL | https://gd-auctions.vercel.app |
| Database | Neon project provisioned through the Vercel integration (env vars `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, …) |
| Storage | Vercel Blob store (`BLOB_READ_WRITE_TOKEN`) |
| Scheduled jobs | `vercel.json` cron (daily) + GitHub Actions (every 10 min) |
| Repository | https://github.com/demhasa/gd-auctions |

Environment variables are documented in [`aplikacioni/.env.example`](./aplikacioni/.env.example).
