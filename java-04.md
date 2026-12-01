# GD Auctions — Java 4 · Zhvillimi i ndërfaqes

**Shkurtesat:** UI (ndërfaqja e përdoruesit); i18n (internationalisation – përkthimi i ndërfaqes);
PWA (aplikacion web progresiv).

> Raporti përshkruan punën që gjendet në repository. Kodi është ruajtur në Git si një commit i vetëm
> (23.11.2026); korrigjimet e ndërfaqes të përshkruara më poshtë janë bërë dhe testuar më 1.12.2026.

## Çfarë ndërtova

Të 24 ekranet e kërkuara ekzistojnë dhe janë të lidhura me të dhëna reale:

| Ekrani | Rruga |
|---|---|
| Faqja kryesore | `/` – hero me foto, kërkim, statistika reale, ankande që mbarojnë së shpejti, kategori, si funksionon, përfitimet, verifikimi, inspektimi |
| Hyrja / Regjistrimi / Demo | `/login`, `/register`, `/demo` |
| Tregu | `/marketplace` – filtra, renditje, rrjetë/listë, numërim mbrapsht |
| Detajet e makinerisë dhe ankandit | `/machines/[id]` – galeri, specifikime, inspektim, dokumente, paneli i ofertës |
| Raporti i inspektimit / Historia e ofertave | `/machines/[id]/inspection`, `/machines/[id]/bids` |
| Paneli i shitësit | `/seller`, `/seller/listings`, `/seller/requests`, `/seller/sales` |
| Krijimi / ndryshimi i inseratit | `/seller/listings/new`, `/seller/listings/[id]/edit?step=…` |
| Paneli i blerësit | `/buyer`, `/buyer/bids`, `/buyer/watchlist`, `/buyer/favorites`, `/buyer/purchases` |
| Kërkimet e ruajtura / Krahasimi | `/saved-searches`, `/compare` |
| Njoftimet / Mesazhet | `/notifications`, `/messages`, `/messages/[id]` |
| Profili i kompanisë / Verifikimi | `/company`, `/companies/[slug]`, `/verification` |
| Administratori | `/admin` + kompanitë, inseratet, mashtrimi, raportimet, kategoritë, cilësimet, auditimi |
| Cilësimet / Llogaria | `/settings`, `/account` |
| Ndihma / Kushtet dhe privatësia | `/help`, `/legal/imprint`, `/legal/privacy`, `/legal/terms`, `/legal/auction-rules` |

Ndërfaqja është në gjermanisht si standard, me çelës EN/DE në header. Të gjitha tekstet janë në
`src/lib/i18n/de.ts` dhe `en.ts` (rreth 1 000 rreshta secili).

## Përmirësimet që bëra pas rishikimit të ekraneve (1.12.2026)

I fotografova ekranet kryesore në 1440 px (desktop) dhe 390 px (telefon) dhe gjeta këto probleme:

1. **“1 bids”, “1 machines selected”.** Formatuesi i teksteve nuk kishte numër njëjës/shumës. E zgjerova
   `fmt()` me sintaksën `{count|Gebot|Gebote}` dhe i përditësova tekstet në të dy gjuhët. Shtova test unit
   “chooses singular or plural forms”.
2. **Teksti i kërkimit në hero priste në mes** (“z. B. Liebherr R 9…”). E shkurtova në
   “Hersteller, Modell oder Kategorie, z. B. Liebherr R 936”.
3. **Paneli i ofertës në telefon ishte shumë poshtë.** Në faqen e makinerisë paneli shfaqej pas
   specifikimeve, përshkrimit, inspektimit dhe dokumenteve, kështu që blerësi duhej të lëvizte shumë për të
   ofertuar. Rrjetin e faqes e ndava në tri pjesë: (1) galeria dhe titulli, (2) paneli i ofertës/blerjes,
   (3) detajet. Në telefon renditja është 1 → 2 → 3; në desktop paneli mbetet kolonë ngjitëse djathtas.
   Nuk përdora shirit fiks poshtë, sepse aty ndodhet shiriti i krahasimit dhe do të mbuloheshin.
4. **Të dhëna testimi në llogaritë demo** (“E2E Liebherr R 926 Test …”) – shih [java-10.md](./java-10.md).

## Sfidat dhe zgjidhjet

- **Çmimet nuk duhet të jenë të vjetruara.** Paneli i ofertës rilexon gjendjen nga
  `GET /api/auctions/:id` çdo 2–8 sekonda (më shpesh në minutat e fundit) dhe e konfirmon ofertën vetëm pas
  përgjigjes së serverit. Për këtë arsye nuk e vendosa çmimin në një shirit statik.
- **Fotot:** janë foto reale nga Wikimedia Commons (licenca CC), të ruajtura lokalisht në
  `public/images/machines/`; autori dhe licenca shfaqen mbi foto.

## Provat që bëra

- Smoke test (`scripts/smoke.mjs`) si vizitor, blerës dhe shitës: të gjitha rrugët kthyen 200, pa gabime në
  konsolë, me ridrejtimet e duhura (p.sh. blerësi te `/admin` → `/`).
- Matja e pozicioneve në faqen e makinerisë pas ndryshimit:

  | Gjerësia | Titulli (y) | Paneli (y) | Specifikimet (y) |
  |---|---|---|---|
  | 390 px | 593 | 833 | 1759 |
  | 1440 px | 866 | 133 (kolona djathtas, x=928) | 1076 |

- Testet e2e për telefonin (Pixel 7): navigimi poshtë shfaqet; të gjitha testet e2e kaluan
  (15/15 pas shtimit të testeve për iPhone dhe service worker – shih [java-10.md](./java-10.md)).

## Ku gjendet puna

- Faqet: `aplikacioni/src/app/`
- Komponentët: `aplikacioni/src/components/` (`client/` për komponentët interaktivë)
- Faqja e makinerisë: `aplikacioni/src/app/machines/[id]/page.tsx`
- Formatuesi: `aplikacioni/src/lib/i18n/format.ts`

## Çfarë mbetet

Rishikim me përdorues realë nga kompanitë e ndërtimit (sidomos formulari i krijimit të inseratit në telefon).

## Ndihma nga AI

AI (Claude Code) ndihmoi në ndërtimin e faqeve, në rishikimin me screenshot dhe në korrigjimet. Matjet dhe
rezultatet e testeve janë nga ekzekutimet reale.
