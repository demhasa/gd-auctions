# GD Auctions — Java 10 · PWA, testimi dhe publikimi

**Shkurtesat:** PWA (Progressive Web App – aplikacion web progresiv); SW (service worker); CI (Continuous
Integration – kontroll automatik pas çdo ndryshimi); E2E (end-to-end – test i plotë në shfletues).

> Raporti përshkruan punën që gjendet në repository dhe testet e ekzekutuara më 1.12.2026, lokalisht dhe
> kundër faqes live.

## 1. PWA

### Çfarë ndërtova
- **Manifest** (`src/app/manifest.ts`): emri, ikonat 192/512 dhe *maskable*, `display: standalone`.
- **Service worker** (`scripts/sw.template.js` → `public/sw.js`, me numër versioni në çdo build):
  - faqet HTML dhe `/api/*` **nuk ruhen kurrë** në cache (kanë sesion dhe çmime live);
  - pa internet shfaqet `offline.html`;
  - kërkesat POST nuk kapen, kështu që **një ofertë nuk mund të ruhet offline** për t'u dërguar më vonë;
  - ruhen vetëm asetet statike publike (maksimum 150).
- **Përditësimet:** versioni i ri nuk aktivizohet në heshtje; shfaqet “Update available → Reload”.
- **Offline:** shiriti “You are offline …” dhe butoni i ofertës çaktivizohet.
- **Telefon:** navigim poshtë, paneli i ofertës menjëherë pas galerisë.

### Dy gabime që gjeta dhe rregullova këtë javë

**a) iPhone: logoja dhe zilja e njoftimeve fshiheshin nën shiritin e statusit.**
Kur aplikacioni instalohej në ekranin bazë të iPhone-it, header-i futej poshtë orës dhe “Dynamic Island”.
Shkaku: `statusBarStyle: "black-translucent"` bashkë me `viewport-fit=cover` i thotë iOS-it ta vizatojë faqen
*nën* shiritin e statusit, ndërsa header-i nuk kishte hapësirë për këtë zonë. Për më tepër, me këtë stil teksti
i shiritit (ora, bateria) është i bardhë dhe nuk shihej mbi header-in e bardhë.
Zgjidhja: `statusBarStyle: "default"` (faqja fillon poshtë shiritit të statusit) dhe, si mbrojtje shtesë,
`padding` me `env(safe-area-inset-top/left/right)` për header-in, shiritin offline dhe navigimin poshtë.
Shtova testin “installed iOS app keeps the header clear of the status bar and notch”.
*Shënim:* emulatori i Chromium nuk ka “notch”, prandaj këtë duhet ta konfirmoj në iPhone real – aplikacioni i
instaluar më parë duhet hequr dhe shtuar sërish që iOS të lexojë tag-un e ri.

**b) Çdo vizitë e parë e rifreskonte faqen pas një sekonde.**
Kur testet E2E u ekzekutuan kundër faqes live, një `page.goto` u ndërpre (“ERR_ABORTED”). E gjeta shkakun:
komponenti i SW e bënte `window.location.reload()` në çdo `controllerchange`, por ky event ndodh edhe në
instalimin e parë (`clients.claim()`). Pra çdo vizitor i ri e shihte faqen të rifreskohej – mund të humbiste
tekstin e shkruar ose të ndërpritej gjatë ofertimit. Tani faqja rifreskohet **vetëm** kur përdoruesi klikon
“Reload”. Testi i ri “first service-worker install does not reload the page” **dështoi në versionin e vjetër
live** dhe kalon pas rregullimit.

## 2. Testimi

| Kontrolli | Rezultati |
|---|---|
| TypeScript (`npm run typecheck`) | ✅ 0 gabime |
| ESLint | ✅ 0 gabime, 0 paralajmërime |
| Unit (Vitest) | ✅ 48 / 48 |
| Integrim me PostgreSQL real | ✅ 11 / 11 (tri herë rresht pas rregullimit të kohës së ofertave) |
| Build i prodhimit | ✅ |
| E2E lokalisht (desktop + Pixel 7) | ✅ 15 / 15 |
| **E2E kundër https://gd-auctions.vercel.app** | ✅ 15 / 15 |
| Smoke test kundër prodhimit (vizitor, blerës, shitës) | ✅ 58 kontrolle rrugësh, pa gabime në shfletues |

Testi më i rëndësishëm, **“complete auction workflow”**, kaloi edhe në prodhim: shitësi krijon inseratin,
ngarkon foton (në Vercel Blob), plotëson inspektimin dhe publikon ankandin → G&D e gjen, e krahason dhe oferton
→ Huber Tiefbau e tejkalon → G&D merr njoftimin “outbid” → ankandi mbyllet nga endpoint-i i planifikuar →
shitësi e pranon rezultatin → shfaqen kontaktet për marrëveshjen. Pas testit, `afterAll` i fshin të dhënat
`E2E …`; kontrolli me SQL në databazën e prodhimit tregoi 0 inserate dhe 0 njoftime të mbetura.

Gjithashtu gjeta një test të dobët: `getByText("Main image")` kapte edhe këshillën “…it becomes the main image”
pas 19 ms, kështu që testi vazhdonte para se të përfundonte ngarkimi dhe në prodhim e ndërpriste atë. E
riprodhova drejtpërdrejt në prodhim: ngarkimi vetë funksionon (HTTP 200 pas ~1,7 s). Testi tani kërkon badge-in
saktësisht. Lista e plotë e gabimeve dhe rregullimeve: [testing.md](./testing.md).

## 3. Publikimi

| | |
|---|---|
| Aplikacioni | **https://gd-auctions.vercel.app** (Vercel, projekti `gd-auctions`, rajoni `fra1`) |
| Deploy-i i fundit | 1.12.2026, status *Ready*, target *production* |
| Databaza | Neon PostgreSQL (projekt i veçantë nga RideShare), migrimet 0000–0004 të aplikuara |
| Të dhënat demo | seed i ri më 1.12.2026: 6 kompani, 13 makineri, 8 ankande (live, i ardhshëm, të mbyllur) |
| Fotot | Vercel Blob (`BLOB_READ_WRITE_TOKEN`) |
| Puna e planifikuar | `/api/cron/close-auctions`: Vercel Cron 1×/ditë + GitHub Actions çdo 10 min |
| Repository | https://github.com/demhasa/gd-auctions (publik) |
| CI | `.github/workflows/ci.yml`: typecheck, lint, unit tests në çdo push |
| Deploy automatik | Vercel është i lidhur me repository-n: çdo push në `main` publikohet në prodhim (root directory `aplikacioni`, Node 24) |

Variablat e mjedisit janë vendosur në Vercel (Production/Preview) dhe nuk janë në Git. GitHub Actions përdor
sekretet `APP_URL` dhe `CRON_SECRET`.

### Instalimi në telefon
- **Android (Chrome):** ⋮ → *Instalo aplikacionin*.
- **iPhone (Safari):** *Ndaj* → *Shto në ekranin bazë*.

## Ku gjendet puna

- `aplikacioni/src/app/manifest.ts`, `aplikacioni/scripts/sw.template.js`, `aplikacioni/scripts/build-sw.mjs`
- `aplikacioni/src/components/client/pwa.tsx`, `online.tsx`, `tab-bar.tsx`, `aplikacioni/src/app/layout.tsx`
- `aplikacioni/tests/`, `aplikacioni/playwright.config.ts`, [testing.md](./testing.md)
- `.github/workflows/`, `aplikacioni/vercel.json`

## Çfarë mbetet

- Konfirmimi i rregullimit të iPhone-it në pajisje reale.
- `RESEND_API_KEY` për email-e reale (tani njoftimet funksionojnë në aplikacion; email-et ruhen si `SKIPPED`).
- Ankandet demo mbarojnë me kalimin e kohës (1–20 ditë); para një prezantimi:
  `cd aplikacioni && npm run db:seed -- --reset`.
- Rishikimi ligjor i teksteve dhe verifikimi i email-it / 2FA para një lansimi real.

## Ndihma nga AI

AI (Claude Code) ndihmoi në PWA, testim, analizën e gabimeve, publikim dhe në këtë raport. Të gjitha rezultatet
e testeve në këtë raport janë nga ekzekutime reale më 1.12.2026.
