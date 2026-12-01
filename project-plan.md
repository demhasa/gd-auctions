# GD Auctions — Plani i projektit

Projekti është ndarë në dhjetë tema javore, sipas strukturës së lëndës. Për secilën temë ka një raport
`java-XX.md` në rrënjë të repository-t.

> **Shënim për historinë e Git-it:** kodi i aplikacionit u ruajt në Git si një commit i vetëm
> (`e833345`, 23 nëntor 2026), ndërsa korrigjimet pas testimit (1 dhjetor 2026) janë në commit-e të veçanta.
> Prandaj raportet janë të organizuara sipas temës dhe përshkruajnë atë që gjendet realisht në kod dhe
> testet që janë ekzekutuar – jo data të sakta për çdo javë.

## Fazat dhe statusi

| Java | Tema | Rezultati kryesor | Statusi |
|---|---|---|---|
| 01 | Ideja dhe analiza e problemit | problemi, përdoruesit, tregu, referencat (G&D, RideShare) | ✅ |
| 02 | Analiza e kërkesave dhe PRD | [PRD.md](./PRD.md), rolet, MVP, kriteret e suksesit | ✅ |
| 03 | Arkitektura dhe dizajnimi | [architecture.md](./architecture.md), stack-u, sistemi i dizajnit | ✅ |
| 04 | Zhvillimi i ndërfaqes | 24 faqe, komponentët UI, gjermanisht/anglisht, telefon/desktop | ✅ |
| 05 | Baza e të dhënave | 35 tabela, migrime 0000–0004, seed, [database.md](./database.md) | ✅ |
| 06 | Autentifikimi dhe rolet | sesione, scrypt, RBAC, verifikimi i kompanive, demo login | ✅ |
| 07 | Menaxhimi i makinerive | krijim/ndryshim inseratesh, foto, dokumente, inspektim, kërkim, krahasim | ✅ |
| 08 | Sistemi i ankandit | motori i ofertave, anti-sniping, mbyllja, çmimi fiks, rezervimet | ✅ |
| 09 | Dashboard, njoftimet, funksione shtesë | panelet e shitësit/blerësit/adminit, njoftime, mesazhe, kundër mashtrimit | ✅ |
| 10 | PWA, testimi dhe publikimi | service worker, 48 + 11 + 13 teste, GitHub, Vercel | ✅ |

## Rreziqet dhe si u trajtuan

| Rreziku | Masa |
|---|---|
| Dy oferta njëkohësisht mbishkruajnë njëra-tjetrën | transaksion + `SELECT … FOR UPDATE`, indeks unik për shumën, test integrimi me 6 blerës paralelë |
| Ankandi nuk mbyllet nëse askush nuk e hap faqen | GitHub Actions çdo 10 minuta + Vercel Cron + mbyllje oportuniste |
| Çmime të vjetruara në PWA | service worker nuk ruan HTML/API; ofertimi çaktivizohet offline |
| Dokumente private të aksesueshme publikisht | ruhen në Postgres, shpërndahen vetëm pas kontrollit të qasjes |
| Të dhënat e testeve përzihen me demon | pastrim transaksional në `afterAll`, edhe kur testi dështon |
| Tekste ligjore të pasakta | shënohen qartë si drafte që duhet t'i shqyrtojë jurist |

## Hapat e ardhshëm (të planifikuara, jo të implementuara)

1. Çelës `RESEND_API_KEY` dhe domen i verifikuar për email-et (tani ruhen në `email_outbox` si `SKIPPED`).
2. Verifikim i email-it dhe autentifikim me dy faktorë.
3. Partneritet me inspektorë të pavarur dhe konfirmim i raporteve nga platforma.
4. Abonime për shitës dhe inserate të promovuara (pas analizës ligjore).
5. Gjuhë të tjera dhe tregje të tjera (Austri, Zvicër, Holandë, Belgjikë).
6. Rishikim ligjor i Impressum, Datenschutz dhe kushteve para lansimit komercial.
