# GD Auctions — PRD (Dokumenti i kërkesave të produktit)

**Shkurtesat:** PRD (Product Requirements Document – dokumenti i kërkesave të produktit); MVP (Minimum
Viable Product – produkti minimal i përdorshëm); B2B (Business to Business – tregti mes kompanive);
PWA (Progressive Web App – aplikacion web progresiv); RBAC (Role-Based Access Control – qasje sipas rolit).

## 1. Përmbledhje

**GD Auctions** është një treg digjital B2B për makineri ndërtimi dhe automjete komerciale të përdorura në
Gjermani. Kompanitë shitëse publikojnë makineritë me të dhëna teknike, foto, dokumente dhe raport inspektimi,
pastaj i shesin me ankand ose me çmim fiks. Kompanitë blerëse i krahasojnë, ndjekin ankandet dhe ofertojnë.

- Tagline (DE): *„Der digitale Marktplatz für Baumaschinen und Nutzfahrzeuge."*
- Tagline (EN): *„The B2B Marketplace for Heavy Machinery."*
- Tregu fillestar: Gjermania, gjuha e ndërfaqes gjermanisht (anglishtja e disponueshme), monedha EUR.
- Identiteti vizual: i lidhur me **G&D Baumaschinen und Nutzfahrzeug GmbH** (logo, e verdha e markës,
  e zeza/antraciti), por GD Auctions ka emrin dhe stilin e vet.

## 2. Problemi

Sot shitja e një eskavatori ose kamioni të përdorur bëhet kryesisht me telefon dhe WhatsApp. Kompania
shitëse duhet të telefonojë tregtarë, të dërgojë foto një nga një, t'u përgjigjet të njëjtave pyetje
teknike disa herë dhe të negociojë me secilin blerës veç e veç. Blerësi nga ana tjetër nuk ka një vend ku i
sheh makineritë e krahasueshme, gjendjen e tyre dhe çmimin aktual. Procesi është i ngadalshëm dhe jo
transparent për të dyja palët.

## 3. Zgjidhja

Një platformë e vetme ku:

1. shitësi regjistron kompaninë, verifikohet nga administratori dhe publikon makinerinë;
2. blerësi e gjen me kërkim dhe filtra, e krahason me makineri të tjera dhe lexon raportin e inspektimit;
3. blerësit e verifikuar ofertojnë në ankand ose dërgojnë kërkesë blerjeje për çmim fiks;
4. të gjitha pyetjet dhe njoftimet kalojnë nëpër platformë, pa e ekspozuar telefonin e shitësit;
5. pas mbylljes së ankandit shitësi e shqyrton rezultatin dhe palët e lidhin kontratën mes vete.

GD Auctions është ndërmjetës: makineria mbetet pronë e shitësit deri në marrëveshjen përfundimtare dhe
platforma nuk garanton gjendjen e saj.

## 4. Përdoruesit dhe rolet

| Roli | Kush | Çfarë mund të bëjë |
|---|---|---|
| **Shitës (SELLER)** | tregtarë makinerish, kompani ndërtimi me makineri të tepërta | regjistrim kompanie, inserate, foto, dokumente, inspektim, ankand / çmim fiks, çmim minimal (reserve), Buy Now, shikim i ofertave, përgjigje pyetjeve, pranim/refuzim i rezultatit, shënim si e shitur, statistika |
| **Blerës (BUYER)** | p.sh. G&D Baumaschinen, kompani ndërtimi, transporti, qiradhënie | kërkim dhe filtra, krahasim, ofertim, Buy Now, kërkesa blerjeje, ndjekje ankandesh, të preferuarat, kërkime të ruajtura, njoftime, mesazhe |
| **Administrator (ADMIN)** | operatori i platformës | verifikim/refuzim/pezullim kompanish, moderim inseratesh, radha e aktivitetit të dyshimtë, raportime, kategori, cilësime (anti-sniping, shfletim publik), regjistri i auditimit |

## 5. Kërkesat funksionale (MVP)

### 5.1 Kompanitë dhe verifikimi
- Regjistrim me emrin ligjor, adresën, shtetin, numrin TVSH (VAT ID), regjistrin tregtar, personin e
  kontaktit, email-in, telefonin dhe faqen web.
- Statuset: `UNVERIFIED`, `PENDING_REVIEW`, `VERIFIED`, `REJECTED`, `SUSPENDED`.
- Kontroll opsional i VAT ID në **VIES** (shërbimi i BE-së) – vetëm si informacion ndihmës; vendimin e merr
  administratori manualisht.
- Vetëm kompanitë e verifikuara mund të ofertojnë. Administratori vendos nëse kompanitë e paverifikuara (dhe
  vizitorët anonimë) mund ta shfletojnë katalogun.
- Simbolet e besimit (“Verified Company”, “Documents provided”, “Inspection report available”) shfaqen vetëm
  kur janë të vërteta.

### 5.2 Makineritë
- Të dhëna të përgjithshme: titulli, prodhuesi, modeli, kategoria, viti, orët e punës ose kilometrat, numri
  serik, vendndodhja, gjendja (Sehr gut / Gut / Gebraucht / Reparaturbedürftig / Ersatzteilspender) dhe
  përshkrimi.
- Specifika sipas kategorisë (p.sh. eskavator: pesha, fuqia, kova, thellësia e gërmimit; kamion: Euro norma,
  transmisioni, akset, pesha bruto) të ruajtura si atribute fleksibile.
- Foto të shumta me foto kryesore, renditje, përshkrime, fshirje dhe progres ngarkimi.
- Dokumente (raport inspektimi, histori servisi, fletë teknike, manual …) me dukshmëri publike / vetëm për
  kompani të verifikuara / private.

### 5.3 Raporti i inspektimit
- Formular i strukturuar (motori, hidraulika, transmisioni, shasia, gomat/zinxhirët, karroceria, defektet,
  historia e mirëmbajtjes, dëshmia e orëve) ose PDF ekzistues.
- Dallim i qartë mes: informacionit të shitësit, inspektimit të pavarur dhe konfirmimit të platformës.

### 5.4 Ankandi
- Çmim fillestar, rritje minimale, çmim minimal opsional, Buy Now opsional, fillim dhe mbarim.
- Validim në server, transaksion me bllokim rreshti, histori e pandryshueshme, kohë e serverit në UTC, shfaqje
  në Europe/Berlin.
- Ndalim i vetë-ofertimit, i ofertave pas mbylljes dhe i dërgimeve të dyfishta.
- Anti-sniping i konfigurueshëm (standard: oferta në 2 minutat e fundit e zgjat ankandin me 2 minuta).
- Mbyllje e besueshme me punë të planifikuar; nëse çmimi minimal nuk arrihet, makineria **nuk** shitet
  automatikisht – vendos shitësi.

### 5.5 Çmimi fiks
- Kërkesë blerjeje, ofertë (nëse çmimi është i negociueshëm), kërkesë për informacion.
- Shitësi pranon / refuzon / kërkon informacion; pranimi e rezervon makinerinë. Dy blerës nuk mund ta
  rezervojnë njëkohësisht të njëjtën makineri.
- “Buy Now” nuk është blerje e përfunduar: është kërkesë që shitësi e shqyrton.

### 5.6 Komunikimi dhe njoftimet
- Mesazhe të lidhura me një inserat (kompania dërguese, marrëse, inserati, mesazhi, koha, lexuar/palexuar).
- Kontaktet e shitësit fshihen dhe ndahen sipas preferencës së shitësit ose pas pranimit të shitjes.
- Njoftime në aplikacion për: ofertë e re, je tejkaluar, ankandi po mbaron, u zgjat, u mbyll, çmimi minimal
  u arrit / nuk u arrit, oferta u pranua, kërkesë e re, mesazh i ri, verifikim i pranuar / refuzuar,
  përputhje me kërkim të ruajtur. Email përmes Resend (opsional).

### 5.7 Kërkimi dhe krahasimi
- Kërkim me tekst të plotë, filtra (prodhuesi, kategoria, modeli, viti, orët, çmimi, vendi, gjendja, statusi,
  verifikimi, inspektimi, ankand / çmim fiks), renditje (më të rejat, përfundojnë së shpejti, çmimi, oferta
  më e lartë, më të shikuarat), pamje rrjetë/listë, kërkime të ruajtura me njoftim.
- Krahasim i deri në 4 makinerive në tabelë me të dhënat reale.

### 5.8 Kundër mashtrimit
Rregulla të thjeshta që krijojnë sinjalizime për shqyrtim manual (oferta të dështuara, ofertim shumë i
shpeshtë, IP e përbashkët, kompani të dyfishta, anulime të përsëritura, çmime të pazakonta). Askush nuk
akuzohet automatikisht. Regjistër auditimi për veprimet e rëndësishme.

### 5.9 PWA
Manifest, ikona, service worker, instalim në Android/iOS, faqe offline, navigim poshtë në telefon. Faqet me
çmime dhe të dhëna llogarie nuk ruhen në cache; nuk lejohen oferta offline.

## 6. Kërkesat jo-funksionale

| Fusha | Kërkesa |
|---|---|
| Siguria | autorizim në server për çdo veprim, fjalëkalime me scrypt, sesione të sigurta, rate limiting, validim i input-it, ngarkime të kontrolluara, dokumente private |
| Saktësia | para si `numeric` / centë të plotë, transaksione dhe bllokime për ofertat |
| Performanca | faqe të renderuara në server, imazhe të optimizuara (AVIF/WebP), indekse për kërkimin |
| Gjuha | gjermanisht si standard, anglisht; arkitekturë për gjuhë të tjera |
| Ligjore | Impressum, Datenschutz, kushtet dhe rregullat e ankandit si **drafte** që duhet t'i shqyrtojë jurist |

## 7. Jashtë fushës së MVP-së

- Pagesa të integruara, escrow, transport dhe logjistikë.
- Abonime dhe tarifa (vetëm arkitektura është menduar për to – shih më poshtë).
- Partneritete me inspektorë të pavarur, aplikacion nativ, tregje të tjera (AT, CH, NL, BE).

## 8. Modeli i biznesit në të ardhmen (pa u implementuar)

Inserate bazë falas me kufi, abonim premium për shitës (më shumë inserate, statistika, foto, vendosje e
veçuar), inserate të promovuara, abonime profesionale për tregtarë të mëdhenj dhe, më vonë, komision për
transaksionet e përfunduara – vetëm pas një modeli të qartë ligjor dhe komercial. MVP-ja nuk tarifon askënd.

## 9. Kriteret e suksesit për demonstrim

Rrjedha e plotë funksionon me të dhëna reale në databazë:

> shitësi regjistrohet → verifikohet → ngarkon makinerinë → shton foto dhe inspektim → publikon ankandin →
> blerësi e gjen → e krahason → oferton → një blerës tjetër konkurron → dërgohen njoftime → ankandi mbyllet →
> shitësi shqyrton rezultatin → palët vazhdojnë me blerjen.

Kjo rrjedhë testohet automatikisht në `aplikacioni/tests/e2e/workflow.spec.ts`.
