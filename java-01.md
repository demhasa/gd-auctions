# GD Auctions — Java 1 · Ideja dhe analiza e problemit

**Shkurtesat:** B2B (Business to Business – tregti mes kompanive); MVP (Minimum Viable Product – produkti
minimal i përdorshëm); PWA (Progressive Web App – aplikacion web progresiv).

> Raporti përshkruan punën që gjendet në repository. Kodi është ruajtur në Git si një commit i vetëm
> (23.11.2026); testet e përmendura janë ekzekutuar më 1.12.2026.

## 1. Problemi

Kompanitë gjermane që duan të shesin një eskavator, një kamion ose një rul të përdorur sot e bëjnë kryesisht
me telefon. Shitësi i telefonon tregtarët e makinerive, dërgon foto me WhatsApp, u përgjigjet të njëjtave
pyetje (“sa orë pune ka?”, “a ka raport servisi?”) dhe negocion me secilin veç e veç. Blerësi nga ana tjetër
nuk ka një vend ku t'i krahasojë makineritë, gjendjen dhe çmimin aktual. Humbet shumë kohë dhe procesi nuk
është transparent.

## 2. Ideja

**GD Auctions** – një treg digjital vetëm për kompani (B2B), ku shitësi e ngarkon makinerinë një herë, me të
dhëna teknike, foto, dokumente dhe raport inspektimi, dhe zgjedh nëse e shet me ankand apo me çmim fiks.
Blerësit e verifikuar e gjejnë, e krahasojnë dhe ofertojnë. Shitësi i menaxhon të gjitha ofertat dhe pyetjet
nga një panel i vetëm.

Platforma nuk e blen dhe nuk e garanton makinerinë: ajo i lidh palët. Kontrata, pagesa dhe transporti
merren vesh mes shitësit dhe blerësit.

## 3. Përdoruesit

- **Kompania shitëse** – tregtar makinerish ose kompani ndërtimi me makineri të tepërta. Do blerës seriozë
  pa telefonata të panevojshme.
- **Kompania blerëse** – p.sh. G&D Baumaschinen und Nutzfahrzeug GmbH, kompani ndërtimi, transporti,
  qiradhënie. Do të shohë gjendjen reale të makinerisë dhe të ofertojë pa telefonuar vazhdimisht.
- **Administratori** – verifikon kompanitë dhe mbikëqyr tregun.

## 4. Tregu

Fillimisht Gjermania (gjuha gjermane, monedha EUR). Më vonë Austria, Zvicra, Holanda dhe Belgjika, prandaj
aplikacioni u ndërtua që në fillim me dy gjuhë (gjermanisht dhe anglisht) dhe me kohë të ruajtur në UTC.

## 5. Referencat që përdora

- **G&D Baumaschinen** ([gdbaumaschinen.de](https://gdbaumaschinen.de/)): logoja, e verdha e markës dhe
  ngjyrat e errëta. GD Auctions ka emrin e vet, por duket e lidhur me G&D. Logot janë në
  `aplikacioni/public/brand/`.
- **Projekti im RideShare** ([demhasa/rideshare-mobile](https://github.com/demhasa/rideshare-mobile)):
  struktura e repository-t (dokumentet dhe raportet në rrënjë, aplikacioni në `aplikacioni/`), Next.js,
  Neon, PWA dhe publikimi në Vercel. GD Auctions është repository dhe databazë krejt e veçantë.
- **Portali akademik i lëndës**: struktura e faqes kryesore të projektit (viti akademik, raportet javore,
  dokumentacioni, linqet). Këtë strukturë e ndoqa në `README.md`, pa kopjuar dizajnin.

## 6. Çfarë është ndryshe nga thjesht “një faqe me shpallje”

1. **Vetëm kompani të verifikuara** ofertojnë – administratori e miraton çdo kompani.
2. **Raport inspektimi** që e dallon qartë atë që thotë shitësi nga një inspektim i pavarur.
3. **Ankand i sigurt** – çdo ofertë kontrollohet në server, me kohën e serverit, dhe nuk mund të ndryshohet.
4. **Komunikim i kontrolluar** – telefoni i shitësit nuk shfaqet për këdo; pyetjet kalojnë në platformë.

## 7. Si e provoj që ideja funksionon?

Kriteri im: rrjedha e plotë duhet të funksionojë me të dhëna reale në databazë – shitësi publikon, dy blerës
konkurrojnë, ankandi mbyllet dhe shitësi vendos. Këtë rrjedhë e mbulon testi automatik
`aplikacioni/tests/e2e/workflow.spec.ts`, i cili kaloi më 1.12.2026 (shih [java-10.md](./java-10.md)).

## 8. Çfarë e lë për më vonë

Pagesat online, transporti, abonimet dhe komisionet. Nuk duhen për të provuar idenë, dhe kanë nevojë për
analizë ligjore.

## Ndihma nga AI (Artificial Intelligence – inteligjencë artificiale)

AI (Claude Code) ndihmoi në strukturimin e idesë, në implementim dhe në shkrimin e këtij raporti. Rezultatet
e testeve që përmenden janë nga ekzekutime reale.
