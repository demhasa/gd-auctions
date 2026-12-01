# GD Auctions — Database

> Neon PostgreSQL, dedicated project for GD Auctions (separate from RideShare). Schema source of truth:
> [`aplikacioni/src/lib/db/schema.ts`](./aplikacioni/src/lib/db/schema.ts). Migrations:
> [`aplikacioni/database/migrations/`](./aplikacioni/database/migrations).

## 1. Conventions

- Primary keys: `uuid` (`gen_random_uuid()`).
- Timestamps: `timestamptz`, stored in UTC; the UI converts to `Europe/Berlin`.
- Money: `numeric(14,2)` in the database, integer cents in application code — never floating point.
- Status columns are `text` with **CHECK constraints** listing the allowed values (easier to extend than
  Postgres enums, still enforced by the database).
- Deletion policy: child data that belongs to a listing (`images`, `documents`, `inspections`, `favorites` …)
  is `ON DELETE CASCADE`; business records (`bids`, `transactions`, `auctions` of a machine) are
  `ON DELETE RESTRICT`; references to people in historical records are `ON DELETE SET NULL`
  (GDPR pseudonymisation).

## 2. Tables (35)

| Area | Tables |
|---|---|
| Identity | `users`, `sessions`, `companies`, `company_members` |
| Verification | `company_verifications`, `company_verification_documents` |
| Files | `stored_files` (Blob URL or private `bytea` content, purpose, SHA-256, size ≤ 8 MB) |
| Machinery | `machinery_categories`, `machinery`, `machinery_attributes`, `machinery_images`, `machinery_documents` |
| Inspection | `inspections`, `inspection_items`, `inspection_photos` |
| Auctions | `auctions`, `bids`, `bid_rejections` |
| Buyer tools | `favorites`, `watched_auctions`, `recently_viewed`, `saved_searches` |
| Notifications | `notifications`, `notification_preferences`, `email_outbox` |
| Communication | `conversations`, `messages` |
| Fixed price | `purchase_requests`, `reservations`, `transactions` |
| Trust & admin | `reports`, `audit_logs`, `suspicious_activity`, `platform_settings`, `rate_limits` |

### Key relationships

```
companies 1─* company_members *─1 users            (several users per company; one company per user)
companies 1─* machinery 1─* machinery_images / machinery_documents / machinery_attributes
machinery 1─0..1 inspections 1─* inspection_items
machinery 1─* auctions 1─* bids *─1 companies (bidder)
machinery 1─* purchase_requests ─ reservations ─ transactions
machinery 1─* conversations (one per buyer company) 1─* messages
users 1─* notifications, favorites, watched_auctions, saved_searches
```

### Flexible specifications

Category-specific technical data (operating weight, engine power, bucket capacity, Euro norm, axle
configuration …) is stored as key/value rows in `machinery_attributes` (`unique (machinery_id, key)`).
The attribute definitions per category (label, unit, type) live in `src/lib/categories.ts`, so a new
machine category needs no schema change. Frequently filtered fields (manufacturer, model, year, hours,
mileage, price, condition, location) are real columns with indexes.

Categories seeded: crawler excavators, compact excavators, wheel loaders, tipper trucks, tractor units,
rollers, cold milling machines, other.

## 3. Status values

| Column | Values |
|---|---|
| `companies.role` | `SELLER`, `BUYER` |
| `companies.verification_status` | `UNVERIFIED`, `PENDING_REVIEW`, `VERIFIED`, `REJECTED`, `SUSPENDED` |
| `machinery.condition` | `VERY_GOOD`, `GOOD`, `USED`, `NEEDS_REPAIR`, `PARTS_DONOR` (Sehr gut … Ersatzteilspender) |
| `machinery.sale_type` | `AUCTION`, `FIXED_PRICE` |
| `machinery.status` | `DRAFT`, `ACTIVE`, `RESERVED`, `SOLD`, `WITHDRAWN`, `REMOVED` |
| `machinery_documents.visibility` | `PUBLIC`, `VERIFIED_COMPANIES`, `PRIVATE` |
| `inspections.source` | `SELLER`, `INDEPENDENT` |
| `auctions.status` / `outcome` | `ACTIVE`, `CLOSED`, `CANCELLED` / `RESERVE_MET`, `RESERVE_NOT_MET`, `NO_BIDS`, `BUY_NOW` |
| `auctions.seller_decision` | `PENDING`, `ACCEPTED`, `DECLINED` |
| `reservations.status` | `ACTIVE`, `RELEASED`, `CONVERTED` |
| `transactions.status` | `PENDING_AGREEMENT`, `COMPLETED`, `CANCELLED` |

## 4. Integrity rules enforced by the database

| Rule | Mechanism |
|---|---|
| Bids can never be changed or deleted | Trigger `bids_immutable` (migration 0001, relaxed in 0003 only for GDPR pseudonymisation of `bidder_user_id`) |
| Bid timestamps come from the server, in accepted order | Trigger `bids_server_time` sets `created_at := clock_timestamp()` (migration 0004) |
| Audit log is append-only | Trigger `audit_logs_append_only` |
| One active auction per machine | Partial unique index `auctions_one_active_per_machine` |
| No two bids with the same amount on one auction | Unique index `bids_amount_unique (auction_id, amount)` |
| A retried bid is stored once | Unique index `bids_idempotency_unique (auction_id, idempotency_key)` |
| One active reservation per machine | Partial unique index `reservations_one_active` |
| One open purchase request per buyer and machine | Partial unique index `purchase_requests_one_open` |
| One open transaction per machine | Partial unique index `transactions_one_open_per_machine` |
| One main image per listing | Partial unique index `machinery_images_one_main` |
| Notifications are not duplicated | Unique index `notifications_dedupe_unique (user_id, dedupe_key)` |
| Sane prices and dates | CHECKs: start price > 0, increment > 0, reserve ≥ start, Buy Now > start, `ends_at > starts_at`, year 1950–2100 … |

## 5. Indexes for search

The marketplace uses a generated `tsvector` column `machinery.search_vector` (`simple` configuration, so
model names such as "R 936" or "TGS 26.480" are not stemmed; weights: title/manufacturer/model A, city B,
description C) with a GIN index for prefix full-text search, plus B-tree indexes on seller, status, category
and `lower(manufacturer)`. `bids (auction_id, created_at)` serves the bid history.

## 6. Migrations

| File | Content |
|---|---|
| `0000_initial_schema.sql` | All tables, constraints and indexes (generated by drizzle-kit) |
| `0001_integrity_triggers.sql` | Immutable bids, server-side bid time, append-only audit log |
| `0002_sale_settings.sql` | `machinery.sale_settings` (JSON): auction settings saved on a draft before it is published |
| `0003_allow_pseudonymisation.sql` | Allows setting user references to NULL for GDPR erasure |
| `0004_bid_clock_timestamp.sql` | Bid time uses `clock_timestamp()` instead of transaction start time (fix found by the concurrency test) |

```bash
cd aplikacioni
npm run db:migrate              # applies pending migrations (uses DATABASE_URL_UNPOOLED)
npm run db:seed -- --reset      # wipes ALL data and reseeds the demo (never run against real customer data)
```

## 7. Seed data

`database/seed.ts` creates, with all times relative to "now":

- **Muster Maschinenhandel GmbH** (seller, verified) — demo user `seller@demo.gd-auctions.de`
- **G&D Baumaschinen und Nutzfahrzeug GmbH** (buyer, verified) — demo user `buyer@demo.gd-auctions.de`
- **Huber Tiefbau GmbH & Co. KG** (second buyer for competing bids) — `buyer2@demo.gd-auctions.de`
- Krämer Bau GmbH, Nordbau Logistik GmbH (verified) and Schmidt Erdbau KG (pending review, for the admin queue)
- an administrator whose credentials come only from `ADMIN_EMAIL` / `ADMIN_PASSWORD` (never published)
- 13 machines (Liebherr R 936, CAT 320 GC, Takeuchi TB290, Mercedes-Benz Arocs 3251, MAN TGS 26.480,
  DAF XF 530, Bomag BW 213, Wirtgen W 210, …) with photos, specifications, inspection reports and documents
- live, upcoming and closed auctions with bid histories, purchase requests, conversations and notifications

Photos are real photographs from Wikimedia Commons under CC licences, stored locally in
`public/images/machines/`; author and licence for each file are in `database/image-credits.json` and shown on
the image.
