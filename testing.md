# GD Auctions — Testing

## 1. How to run

```bash
cd aplikacioni
npm run typecheck          # TypeScript, strict
npm run lint               # ESLint (next/core-web-vitals + typescript)
npm run test:unit          # Vitest, pure logic, no database needed
npm run test:integration   # Vitest against the real Neon database (data prefixed "itest-", removed afterwards)
npm run build              # production build
npm run test:e2e           # Playwright, starts `next start -p 3100` (run `npm run build` first)
BASE_URL=https://gd-auctions.vercel.app npx playwright test tests/e2e/security.spec.ts   # against production
node scripts/smoke.mjs     # visits every route as anonymous / buyer / seller and reports errors
```

> **Windows note:** start Vitest from a shell whose working directory uses an upper-case drive letter
> (`C:\…`). If the path is `c:\…`, Vitest loads two copies of itself and every file fails with
> "Vitest failed to find the current suite". This is a tooling issue, not a test failure.

> **Rate limits are real in tests:** demo login is limited to 30 per IP per 10 minutes. Running the smoke
> script, screenshots and the e2e suite back to back from one machine can exhaust it; wait 10 minutes.

GitHub Actions ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml)) runs typecheck, lint and unit tests
on every push to `main`. Integration and e2e tests need database credentials and are run locally.

## 2. Test suites

### Unit — `tests/unit/` (48 tests)

| File | Covers |
|---|---|
| `money.test.ts` | exact cent arithmetic, parsing of German/English amounts, formatting |
| `auction-rules.test.ts` | minimum next bid, increments, self-bidding, verification, closed/not started, anti-sniping extension window, outcome (no bids / reserve met / not met), auction phase |
| `misc.test.ts` | upload type detection by magic bytes, Berlin ⇄ UTC conversion (incl. DST), search filter parsing, sale input checks, VAT ID normalisation, registration/listing validation, DE/EN dictionaries have identical keys, placeholder and plural formatting |

### Integration — `tests/integration/auction-engine.test.ts` (11 tests, real Postgres)

1. accepts a valid bid sequence and notifies the outbid company and the seller
2. enforces the minimum increment, blocks self-bidding and unverified companies
3. is idempotent: the same key sent twice in parallel creates exactly one bid
4. **serialises simultaneous identical bids:** 6 buyers, same amount → exactly one wins, none overwrite each other
5. **keeps a consistent, strictly increasing history under concurrent different bids**
6. extends the auction when a bid arrives in the anti-sniping window
7. closes exactly once, never auto-sells below reserve, and rejects bids afterwards
8. lets the seller accept the result: reservation, transaction and contact sharing
9. Buy Now ends the auction and reserves the machine (but is not a completed purchase)
10. keeps bid history immutable at the database level (UPDATE/DELETE rejected)
11. **prevents two buyers from reserving the same fixed-price machine simultaneously**

### End-to-end — `tests/e2e/` (15 tests, Playwright)

| Spec | Tests |
|---|---|
| `workflow.spec.ts` (desktop) | **Complete workflow:** seller creates listing → specs → photo upload → inspection → auction settings → publish; buyer finds it, compares, opens inspection, bids; second buyer outbids; outbid notification; seller sees bids; auction ends; cron closes it; seller accepts; contact details shared |
| `security.spec.ts` (desktop) | anonymous redirect; role isolation by URL; cross-company listing access; bid API auth + CSRF origin + validation; sellers cannot bid; private documents not downloadable by other companies; cron secret required; no-store on live API; security headers |
| `mobile.spec.ts` (Pixel 7) | manifest and icons; installed iOS app keeps the header clear of the status bar (`status-bar-style: default`, safe-area padding); first service-worker install does not reload the page; bottom navigation; service worker registers, offline fallback shown, bidding disabled offline |

The workflow test's `afterAll` hook (`tests/e2e/cleanup.ts`) removes every listing whose title starts with
`E2E ` and its notifications, inside one transaction, **even if the test fails**, so the demo accounts stay clean.

## 3. Results (1 December 2026, local, Windows 11, Node 24.21)

| Check | Result |
|---|---|
| `npm run typecheck` | ✅ 0 errors |
| `npm run lint` | ✅ 0 errors, 0 warnings |
| Unit tests | ✅ 48 / 48 |
| Integration tests | ✅ 11 / 11 — three consecutive runs after the fix below |
| `npm run build` | ✅ all routes compiled |
| E2E (desktop + mobile), local | ✅ 15 / 15 |
| E2E (desktop + mobile), **against production** `BASE_URL=https://gd-auctions.vercel.app` | ✅ 15 / 15 |
| Smoke test against production | ✅ 58 route checks, no browser errors |
| Smoke test (anonymous, buyer, seller, all routes) | ✅ all routes 200, no browser errors, correct role redirects |

### Bugs found and fixed during this test round

1. **Bid timestamps did not follow the real bid order under concurrency.**
   *Found by:* integration test "keeps a consistent, strictly increasing history under concurrent different
   bids" (expected 47 000 ≥ 50 000).
   *Cause:* the trigger stamped bids with `now()`, which in PostgreSQL is the **start** of the transaction. A
   bid whose transaction started first but waited on the row lock got an earlier timestamp than the bid it
   actually followed, so history sorted by time could show a higher bid before a lower one. The same clock was
   used to decide whether the auction was still open.
   *Fix:* migration `0004_bid_clock_timestamp.sql` and `dbNow()` use `clock_timestamp()` (time of execution,
   after the lock is held). The test passed in three consecutive runs afterwards.
2. **E2E test data appeared in the demo accounts** ("E2E Liebherr R 926 Test …" in dashboards and
   notifications). Cleanup ran only when the test passed and did not remove notifications. Replaced by the
   transactional `afterAll` purge; existing leftovers removed (`npx tsx scripts/purge-e2e.ts`).
3. **"1 bids", "1 machines selected"** — added singular/plural forms to the i18n formatter (`{count|bid|bids}`)
   with unit tests; the e2e assertion was updated from `/machines selected/` to `/machines? selected/`.
4. **Mobile machine page:** the bid / purchase panel was rendered after specifications, description,
   inspection and documents. The grid now places it directly under the gallery and title on phones (measured:
   title y=593, panel y=833, specs y=1759 at 390 px) while desktop keeps the sticky right column.
5. Lint warnings (2 unused parameters) fixed; Playwright output folders added to ESLint ignores.
6. **iPhone PWA: logo and notification bell hidden under the status bar** (reported by the project owner).
   `statusBarStyle: "black-translucent"` with `viewport-fit=cover` makes iOS draw the page underneath the
   status bar / Dynamic Island, and the header had no safe-area padding. Fix: `statusBarStyle: "default"` (page
   starts below the status bar) plus `env(safe-area-inset-*)` padding on the header, offline banner and tab bar.
   Regression test checks the meta value and the header's safe-area class. *Not verified on a physical iPhone
   by me* — Chromium/WebKit emulation has no notch; please confirm on your device (remove and re-add the
   home-screen app so iOS picks up the new meta tag).
7. **Every first visit reloaded the page about one second after opening.** Found when the e2e suite ran
   against production (`page.goto` aborted). The service-worker client reloaded on every `controllerchange`,
   which also fires on the first install (`clients.claim()`), so a first-time visitor could lose form input
   or be interrupted while bidding. Now it reloads only after the user clicks "Reload" in the update prompt.
   The new test "first service-worker install does not reload the page" **failed against the old production
   build** and passes after the fix.
8. **Weak e2e assertion hid a race:** `getByText("Main image")` also matched the photo tip "…it becomes the
   main image" after 19 ms, so the test navigated away and aborted the upload on production (status −1 in the
   trace). A direct reproduction on production showed the upload itself works (HTTP 200 after ~1.7 s, row
   created, badge shown). The assertion now matches the badge exactly. The offline test now opens a live
   auction explicitly instead of the first card (after reseeding, the first card was an upcoming auction).

### Notes

- One e2e run failed at the second demo login because the demo-login rate limit (30 per 10 min per IP) had
  been exhausted by the smoke and screenshot scripts run just before. After the window expired the workflow
  test passed. This confirms the limiter works; it is not a product bug.
- Production deployment and verification details: [java-10.md](./java-10.md).

## 4. Manual checks

- Screens reviewed at 1440 px and 390 px: landing page, marketplace (grid/list, filters), machine detail
  (live and ended auction), demo login, buyer dashboard, seller dashboard, create listing, comparison.
- PWA: installable in Chrome/Edge (manifest + service worker + icons); on iOS via Safari → Share →
  "Zum Home-Bildschirm".
