<p align="center">
  <img src="aplikacioni/public/brand/gd-logo-black.svg" alt="G&D" height="56">
</p>

<h1 align="center">GD Auctions</h1>

<p align="center">
  <b>Der digitale Marktplatz für Baumaschinen und Nutzfahrzeuge.</b><br>
  <i>The B2B Marketplace for Heavy Machinery.</i>
</p>

<p align="center">
  <a href="https://gd-auctions.vercel.app"><b>▶ Aplikacioni live</b></a> ·
  <a href="https://gd-auctions.vercel.app/demo">Demo login</a> ·
  <a href="./PRD.md">PRD</a> ·
  <a href="./architecture.md">Arkitektura</a> ·
  <a href="#raportet-javore">Raportet javore</a>
</p>

---

## Projekti

| | |
|---|---|
| **Studenti** | Agim Demhasaj |
| **Institucioni** | Kolegji AAB — Inxhinieri Softuerike, viti i tretë |
| **Viti akademik** | 2026/2027 |
| **Lloji** | Projekt universitar + MVP me potencial komercial |
| **Kompania referencë (identiteti vizual, blerësi demo)** | G&D Baumaschinen und Nutzfahrzeug GmbH — [gdbaumaschinen.de](https://gdbaumaschinen.de/) |
| **Repository** | [github.com/demhasa/gd-auctions](https://github.com/demhasa/gd-auctions) |
| **Aplikacioni** | [gd-auctions.vercel.app](https://gd-auctions.vercel.app) |

**GD Auctions** është një treg digjital B2B për makineri ndërtimi dhe automjete komerciale të përdorura në
Gjermani. Kompanitë shitëse publikojnë makineritë me të dhëna teknike, foto, dokumente dhe raport
inspektimi; kompanitë blerëse të verifikuara i krahasojnë, i ndjekin dhe ofertojnë në ankand ose dërgojnë
kërkesë blerjeje me çmim fiks. Gjithë komunikimi kalon nëpër platformë, kështu që shitësi nuk merr dhjetëra
telefonata për të njëjtat pyetje.

Platforma është ndërmjetëse: makineria mbetet pronë e shitësit, shitësi përgjigjet për saktësinë e
inseratit dhe kontrata, pagesa e transporti merren vesh drejtpërdrejt mes palëve.

## Demonstrimi

Hap [gd-auctions.vercel.app/demo](https://gd-auctions.vercel.app/demo) dhe zgjidh:

| Butoni | Kompania | Roli |
|---|---|---|
| **Als Verkäufer anmelden** | Muster Maschinenhandel GmbH | Shitës: inserate, ankande, oferta, pyetje, vendime |
| **Als Käufer anmelden** | G&D Baumaschinen und Nutzfahrzeug GmbH | Blerës: kërkim, krahasim, ofertim, ndjekje, kërkesa |
| Käufer 2 | Huber Tiefbau GmbH & Co. KG | Blerës i dytë për oferta konkurruese |

Llogaritë demo janë të vërteta në databazë (Neon PostgreSQL), por kompanitë Muster, Huber etj. janë fiktive.
Kredencialet e administratorit nuk publikohen.

**Rrjedha kryesore që mund ta provosh:** shitësi krijon inseratin → shton foto dhe inspektim → publikon
ankandin → blerësi e gjen dhe e krahason → oferton → blerësi i dytë e tejkalon → njoftimet arrijnë → ankandi
mbyllet → shitësi e pranon rezultatin → kontaktet ndahen për marrëveshjen.

## Raportet javore

| Java | Tema | Raporti |
|---|---|---|
| 01 | Ideja dhe analiza e problemit | [java-01.md](./java-01.md) |
| 02 | Analiza e kërkesave dhe PRD | [java-02.md](./java-02.md) |
| 03 | Arkitektura dhe dizajnimi | [java-03.md](./java-03.md) |
| 04 | Zhvillimi i ndërfaqes | [java-04.md](./java-04.md) |
| 05 | Baza e të dhënave | [java-05.md](./java-05.md) |
| 06 | Autentifikimi dhe rolet | [java-06.md](./java-06.md) |
| 07 | Menaxhimi i makinerive | [java-07.md](./java-07.md) |
| 08 | Sistemi i ankandit | [java-08.md](./java-08.md) |
| 09 | Dashboard, njoftimet dhe funksionalitetet shtesë | [java-09.md](./java-09.md) |
| 10 | PWA, testimi dhe publikimi | [java-10.md](./java-10.md) |

## Dokumentacioni

| Dokumenti | Përmbajtja | Gjuha |
|---|---|---|
| [PRD.md](./PRD.md) | problemi, përdoruesit, kërkesat, MVP, modeli i biznesit | shqip |
| [project-plan.md](./project-plan.md) | fazat, statusi, rreziqet, hapat e ardhshëm | shqip |
| [architecture.md](./architecture.md) | stack-u, struktura, rrjedha e kërkesave, motori i ankandit, PWA, publikimi | anglisht |
| [database.md](./database.md) | 35 tabelat, relacionet, rregullat e integritetit, migrimet, seed | anglisht |
| [API.md](./API.md) | route handlers dhe server actions | anglisht |
| [testing.md](./testing.md) | testet, rezultatet, gabimet e gjetura dhe të rregulluara | anglisht |
| [SECURITY.md](./SECURITY.md) | autentifikimi, RBAC, ngarkimet, integriteti i ankandit, kundër mashtrimit | anglisht |

Dokumentet teknike janë në anglisht sepse kodi, emrat e tabelave dhe komentet janë në anglisht; raportet
dhe dokumentet akademike janë në shqip.

## Rezultatet teknike

- **24 faqe** për vizitorë, shitës, blerës dhe administrator (shih [java-04.md](./java-04.md)).
- **Ankand i besueshëm:** validim në server, transaksione me bllokim rreshti, histori e pandryshueshme,
  anti-sniping, mbyllje e planifikuar; testuar me oferta paralele.
- **Verifikimi i kompanive:** vetëm kompanitë e miratuara nga administratori ofertojnë; kontroll VIES si ndihmë.
- **Raporte inspektimi** që dallojnë informacionin e shitësit nga inspektimi i pavarur.
- **PWA:** instalim në Android/iOS, navigim poshtë në telefon, faqe offline, pa oferta offline.
- **Testet:** 48 unit, 11 integrimi (PostgreSQL real), 15 end-to-end (desktop + telefon), të gjitha të kaluara
  edhe kundër faqes live.

## Pamje nga aplikacioni

| Faqja kryesore | Tregu |
|---|---|
| ![Faqja kryesore](assets/screenshots/01-landing.jpg) | ![Tregu](assets/screenshots/02-marketplace.jpg) |
| **Ankandi (Liebherr R 936)** | **Demo login** |
| ![Ankandi](assets/screenshots/04-machine-auction.jpg) | ![Demo login](assets/screenshots/03-demo-login.jpg) |
| **Paneli i blerësit (G&D)** | **Paneli i shitësit (Muster)** |
| ![Paneli i blerësit](assets/screenshots/05-buyer-dashboard.jpg) | ![Paneli i shitësit](assets/screenshots/06-seller-dashboard.jpg) |

<p align="center">
  <img src="assets/screenshots/07-mobile-machine.jpg" alt="Makineria në telefon" width="260">
  &nbsp;&nbsp;
  <img src="assets/screenshots/08-mobile-marketplace.jpg" alt="Tregu në telefon" width="260">
</p>

Pamjet janë marrë nga faqja live më 1.12.2026.

## Teknologjitë

Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 · Drizzle ORM · Neon PostgreSQL · Vercel (Blob, Cron) ·
GitHub Actions · Vitest · Playwright · Zod · Lucide

## Nisja lokale

Nevojitet Node.js 24 dhe një databazë Neon PostgreSQL (e veçantë, jo ajo e RideShare).

```bash
cd aplikacioni
cp .env.example .env.local        # plotëso DATABASE_URL, DATABASE_URL_UNPOOLED, CRON_SECRET, ADMIN_* …
npm install
npm run db:migrate                # krijon tabelat
npm run db:seed -- --reset        # KUJDES: fshin të gjitha të dhënat dhe krijon demon
npm run dev                       # http://localhost:3000
```

Variablat e mjedisit janë të përshkruara në [`aplikacioni/.env.example`](./aplikacioni/.env.example).
Vlerat reale ruhen vetëm në `.env.local` (i përjashtuar nga Git) dhe në Vercel; nuk publikohen kurrë.

| Variabla | Përdorimi |
|---|---|
| `DATABASE_URL` / `DATABASE_URL_UNPOOLED` | lidhja me Neon (aplikacioni / migrimet) |
| `BLOB_READ_WRITE_TOKEN` | fotot e inserateve në Vercel Blob (opsionale lokalisht) |
| `CRON_SECRET` | mbron `/api/cron/close-auctions` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | administratori i krijuar nga seed |
| `RESEND_API_KEY`, `EMAIL_FROM` | email-et (opsionale) |
| `APP_URL` | URL publike për lidhjet në email |

Testet: shih [testing.md](./testing.md).

## Instalimi si aplikacion (PWA)

- **Android (Chrome):** hap faqen → menyja ⋮ → *Instalo aplikacionin*.
- **iPhone/iPad (Safari):** hap faqen → *Ndaj* → *Shto në ekranin bazë* (*Zum Home-Bildschirm*).
- **Desktop (Chrome/Edge):** ikona e instalimit në shiritin e adresës.

Kur nuk ka internet shfaqet faqja offline; çmimet nuk shfaqen nga cache dhe ofertimi çaktivizohet.

## Struktura e repository-t

```
/
├── README.md, PRD.md, project-plan.md, architecture.md, database.md, API.md, testing.md, SECURITY.md
├── java-01.md … java-10.md          raportet javore
├── assets/screenshots/              pamje nga aplikacioni live
├── .github/workflows/               CI dhe mbyllja e ankandeve çdo 10 minuta
└── aplikacioni/                     aplikacioni Next.js
    ├── src/app/                     faqet dhe API
    ├── src/components/              komponentët e ndërfaqes
    ├── src/lib/                     logjika: ankandi, autentifikimi, shërbimet, databaza, i18n
    ├── database/                    migrimet SQL dhe seed
    ├── public/                      logot, ikonat, fotot e makinerive, faqja offline
    ├── scripts/                     service worker, ikona, screenshot, smoke test
    └── tests/                       unit, integration, e2e
```

## Burimet dhe licencat

- Logoja dhe ngjyrat e G&D janë marrë nga [gdbaumaschinen.de](https://gdbaumaschinen.de/) për identitetin
  vizual të projektit; të gjitha të drejtat mbi markën i mbeten G&D Baumaschinen und Nutzfahrzeug GmbH.
- Fotot e makinerive janë nga Wikimedia Commons me licenca Creative Commons; autori dhe licenca për çdo foto
  janë në [`aplikacioni/database/image-credits.json`](./aplikacioni/database/image-credits.json) dhe shfaqen
  mbi foto.
- Tekstet ligjore (Impressum, Datenschutz, kushtet, rregullat e ankandit) janë **drafte** dhe duhet t'i
  shqyrtojë një jurist para çdo përdorimi komercial.
