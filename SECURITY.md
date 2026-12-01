# GD Auctions — Security

> Status: university project / MVP. The measures below are implemented and tested (see
> [testing.md](./testing.md)). No external security audit or certification has been carried out.

## Reporting a vulnerability

Please do not open a public GitHub issue. Contact the repository owner through GitHub
([@demhasa](https://github.com/demhasa)) and describe the issue and how to reproduce it.

## 1. Authentication and sessions

- Company users sign in with e-mail and password. Passwords are hashed with **scrypt** (N=16384, r=8, p=1,
  random 16-byte salt, NFKC-normalised) and compared in constant time. Unknown e-mails are checked against a
  dummy hash so response times do not reveal which accounts exist.
- Sessions: 32-byte random token in the `gda_session` cookie (`HttpOnly`, `SameSite=Lax`, `Secure` in
  production, 7 days). Only the **SHA-256 hash** of the token is stored in `sessions`, so a database leak
  does not expose usable sessions. Users can sign out all other sessions.
- Login rate limits: 10 attempts per e-mail and 30 per IP per 15 minutes; registration 5 per IP per hour;
  demo login 30 per IP per 10 minutes. Repeated failures raise a `LOGIN_FAILURES` flag for admins.
- Demo accounts are flagged `is_demo` and can only be entered through the demo page. Administrator
  credentials are never shown in the UI or the repository; they come from `ADMIN_EMAIL` / `ADMIN_PASSWORD`.

## 2. Authorisation (RBAC)

| Role | Access |
|---|---|
| Anonymous | landing page, public catalogue (if enabled by admin), help, legal pages |
| BUYER company | buyer dashboard, bids, Buy Now, purchase requests, favourites, watchlist, saved searches, messages |
| SELLER company | seller dashboard, listings (own only), uploads, inspections, auction decisions, requests, messages |
| ADMIN (platform role) | `/admin/**`: verification, suspension, listing moderation, fraud queue, reports, settings, audit log |

- `src/proxy.ts` only redirects signed-out visitors; **every** page, server action and API route re-checks the
  session and role on the server (`src/lib/auth/guards.ts`).
- Ownership is part of each query (`… where seller_company_id = :sessionCompany`), so changing IDs in URLs,
  hidden fields or API bodies cannot reach another company's listings, documents, messages or requests.
- Only companies with status `VERIFIED` can bid or send purchase requests. Verification is granted manually
  by an administrator; a successful **VIES** VAT lookup is shown as supporting information only.

## 3. Input, output and requests

- All inputs are validated with **zod** on the server; amounts are parsed into integer cents.
- SQL is built exclusively through Drizzle's parameterised query builder / tagged templates (no string
  concatenation of user input).
- React escapes all output; there is no `dangerouslySetInnerHTML` with user content.
- CSRF: server actions use Next.js' origin check; JSON routes that change state require a same-origin
  `Origin` header (`isSameOrigin`).
- Security headers on every response: `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`,
  `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`
  (camera, microphone, geolocation, payment disabled), `Content-Security-Policy` with
  `frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'`.
- API responses with live data: `Cache-Control: private, no-store`.

## 4. Uploads and private documents

- Images: JPEG/PNG/WebP; documents: PDF/JPEG/PNG; max. 4 MB; the **real type is detected from magic bytes**,
  the browser's MIME type is ignored. Files are stored with a SHA-256 checksum.
- Public listing photos go to Vercel Blob. **Private documents** (verification documents, inspection PDFs,
  documents with visibility `PRIVATE` / `VERIFIED_COMPANIES`) are stored in Postgres and are only delivered by
  `GET /api/files/:id` after an access check; they never have a public URL.

## 5. Auction integrity

- Bids are validated only on the server inside a transaction with a row lock on the auction
  (`SELECT … FOR UPDATE`); the server clock (`clock_timestamp()`) decides whether an auction is open.
- Self-bidding, bidding by sellers/unverified companies, bids below the minimum, bids after closing and
  duplicate submissions (idempotency key) are rejected.
- Bids are **immutable** (database trigger) and stamped with the server time (trigger).
- Bid rate limit per user (default 10/min). The reserve amount is never sent to buyers.
- A sale is never completed automatically; the seller decides and the contract is concluded outside the
  platform.

## 6. Anti-fraud (rule-based, MVP)

Suspicious patterns create entries in `suspicious_activity` for **manual review**; nobody is blocked or
accused automatically.

| Rule | Trigger |
|---|---|
| `FAILED_BIDS` | many rejected bids in a short time |
| `BID_FREQUENCY` | unusually frequent bidding |
| `SELF_BID_ATTEMPT` | a company tries to bid on its own machine |
| `SELLER_IP_BIDDING` / `SHARED_IP_BIDDING` | bids from the seller's IP or several bidder companies from one IP (possible shill bidding) |
| `DUPLICATE_COMPANY` | registration with an existing VAT ID / company data |
| `LOGIN_FAILURES` | repeated failed logins |
| `CANCELLATIONS` | repeated auction cancellations |
| `PRICE_ANOMALY` | listing price far outside the usual range |

Important actions (login, publish, bids, decisions, verification, admin changes) are written to the
append-only `audit_logs` table (enforced by a database trigger).

## 7. Secrets and configuration

- Secrets live only in Vercel environment variables and the git-ignored `aplikacioni/.env.local`;
  `.env.example` documents the names. `.gitignore` excludes `.env*` (except the example) and `.vercel/`.
- The cron endpoint requires `Authorization: Bearer $CRON_SECRET` (constant-time comparison).
- GitHub Actions uses repository secrets `APP_URL` and `CRON_SECRET`.

## 8. PWA and privacy

- The service worker never caches HTML pages or `/api/*` (session data, live prices) and never intercepts
  POST requests, so bids cannot be queued offline; the bid form is disabled while offline.
- Seller contact details are hidden by default and disclosed only according to the seller's setting
  (after approval of a request / to verified companies / never) or after an accepted sale.
- GDPR: user references in bids and audit logs can be pseudonymised (set to NULL) without breaking the
  immutable history (migration 0003).

## 9. Legal texts

Imprint (Impressum), privacy policy (Datenschutzerklärung), terms and auction rules exist at `/legal/*` as
**drafts**. They describe how the platform works, contain placeholders for the operating company and must be
reviewed by a lawyer before any commercial launch. They state that sellers are responsible for listing
accuracy, that GD Auctions does not guarantee machine condition, that independent inspections are marked as
such, and that purchase contracts, payment and delivery are agreed directly between buyer and seller.

## 10. Known limitations

- No multi-factor authentication and no e-mail address verification yet.
- Rate limits are fixed-window counters in Postgres, adequate for the MVP but not a DDoS protection.
- E-mail delivery requires `RESEND_API_KEY`; without it, e-mails are stored in `email_outbox` as `SKIPPED`
  (in-app notifications work regardless).
- Malware scanning of uploaded documents is not implemented (type and size checks only).
