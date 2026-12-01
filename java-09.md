# GD Auctions — Java 9 · Dashboard, njoftimet dhe funksionalitetet shtesë

> Raporti përshkruan punën që gjendet në repository. Kodi është ruajtur në Git si një commit i vetëm
> (23.11.2026); testet e përmendura janë ekzekutuar më 1.12.2026.

## Çfarë ndërtova

### Paneli i shitësit (`/seller`)
Ankande aktive, drafte, ankande të përfunduara, kërkesa në pritje, totali i ofertave, kompani të interesuara,
shikime të inserateve, shkalla e konvertimit (sa inserate të mbyllura përfunduan me shitje të pranuar),
aktiviteti i fundit dhe seksioni **“Needs your decision”** për ankandet që presin vendimin e shitësit.
Nën-faqet: inseratet, kërkesat (blerje me çmim fiks dhe oferta), historia e shitjeve, mesazhet.

### Paneli i blerësit (`/buyer`)
Oferta aktive, ankande ku je tejkaluar, ankande të fituara, të ndjekura, të preferuarat, kërkesat e blerjes,
makineritë e para së fundmi dhe njoftimet. Nën-faqet: ofertat e mia, lista e ndjekjes, të preferuarat,
kërkesat, kërkimet e ruajtura.

### Paneli i administratorit (`/admin`)
Statistika të platformës, verifikimi i kompanive, inseratet (heqje/rikthim), radha e aktivitetit të dyshimtë,
raportimet, kategoritë, cilësimet (anti-sniping, shfletimi publik, kufiri i fotove, kufiri i ofertave në
minutë) dhe regjistri i auditimit.

### Njoftimet
Njoftime në aplikacion për: ofertë e re, je tejkaluar, ankandi po mbaron, u zgjat, u mbyll, reserve u arrit /
nuk u arrit, oferta u pranua, kërkesë blerjeje e re / e pranuar, mesazh i ri, verifikim i pranuar / refuzuar,
përputhje me kërkim të ruajtur. Çdo njoftim ka një `dedupe_key` unik, kështu që i njëjti ngjarje nuk njofton dy
herë. Preferencat (në aplikacion / email) ndryshohen te `/settings`. Email-et futen në tabelën
`email_outbox` në të njëjtin transaksion dhe dërgohen nga puna e planifikuar përmes Resend.

### Mesazhet dhe privatësia e shitësit
Çdo bisedë është e lidhur me një inserat dhe me kompaninë blerëse (kompania dërguese, marrëse, inserati,
mesazhi, koha, lexuar). Shitësi zgjedh kur shihen kontaktet e tij: pas miratimit, për kompani të verifikuara
ose kurrë; pas një shitjeje të pranuar kontaktet ndahen automatikisht që palët të lidhin kontratën.

### Kundër mashtrimit
Rregulla që krijojnë sinjalizime për shqyrtim manual: shumë oferta të refuzuara, ofertim shumë i shpeshtë,
tentativë për ofertë te vetja, oferta nga IP e shitësit ose disa kompani nga e njëjta IP, kompani e dyfishtë,
shumë hyrje të dështuara, anulime të përsëritura, çmim i pazakontë. Askush nuk bllokohet automatikisht.

## Sfidat dhe zgjidhjet

- **Të dhëna testimi në panelet demo.** Në rishikimin e 1.12.2026 pashë që paneli i G&D dhe i Muster
  shfaqnin “E2E Liebherr R 926 Test …” dhe njoftime për to. Testi e2e i fshinte të dhënat vetëm kur kalonte
  dhe nuk i fshinte njoftimet. E zëvendësova me `afterAll` që ekzekutohet gjithmonë dhe fshin inseratet `E2E …`
  bashkë me ofertat, ankandet, njoftimet dhe skedarët, në **një transaksion**. Trigger-i i ofertave të
  pandryshueshme çaktivizohet vetëm brenda atij transaksioni (ALTER TABLE merr bllokim ekskluziv, kështu që
  asnjë sesion tjetër nuk e sheh tabelën pa trigger). Mbetjet ekzistuese i fshiva me
  `npx tsx scripts/purge-e2e.ts`; kontrolli me SQL tregoi 0 inserate dhe 0 njoftime “E2E”.

## Provat që bëra

- Smoke test: të gjitha faqet e paneleve (blerës, shitës) kthyen 200 pa gabime.
- E2E “complete auction workflow”: shitësi i sheh ofertat me emrat e kompanive; blerësi merr njoftimin
  “outbid”; pas pranimit shfaqet “Direct contact”.
- Pas ekzekutimit të testeve: 0 të dhëna “E2E” në databazë, edhe pas një ekzekutimi që dështoi.

## Ku gjendet puna

- `aplikacioni/src/app/seller/`, `…/buyer/`, `…/admin/`, `…/notifications/`, `…/messages/`
- `aplikacioni/src/lib/services/dashboards.ts`, `notifications.ts`, `email.ts`, `messaging.ts`, `fraud.ts`
- `aplikacioni/tests/e2e/cleanup.ts`, `aplikacioni/scripts/purge-e2e.ts`

## Çfarë mbetet

Email-et kërkojnë `RESEND_API_KEY` dhe një domen të verifikuar; tani ruhen si `SKIPPED` në `email_outbox`
(njoftimet në aplikacion funksionojnë).

## Ndihma nga AI

AI (Claude Code) ndihmoi në panelet, njoftimet, pastrimin e të dhënave të testeve dhe në këtë raport.
