# GD Auctions — Java 7 · Menaxhimi i makinerive

**Shkurtesat:** MIME (lloji i skedarit); CDN (rrjet për shpërndarjen e përmbajtjes).

> Raporti përshkruan punën që gjendet në repository. Kodi është ruajtur në Git si një commit i vetëm
> (23.11.2026); testet e përmendura janë ekzekutuar më 1.12.2026.

## Çfarë ndërtova

### Krijimi dhe ndryshimi i inseratit
Shitësi e krijon inseratin me një magjistar me gjashtë hapa (`/seller/listings/[id]/edit?step=…`):

1. **basics** – titulli, prodhuesi, modeli, kategoria, viti, orët ose kilometrat, numri serik, vendi,
   gjendja (Sehr gut … Ersatzteilspender) me shpjegim, përshkrimi.
2. **specs** – fusha sipas kategorisë (eskavator: pesha, fuqia e motorit, kova, thellësia e gërmimit, gjendja
   e zinxhirëve…; kamion: Euro norma, transmisioni, akset, pesha bruto, karroceria…).
3. **photos** – foto të shumta, foto kryesore, renditje, përshkrime, fshirje, progres ngarkimi dhe këshilla
   për fotografim të mirë. Fotot zvogëlohen në shfletues para ngarkimit.
4. **documents** – raport inspektimi, histori servisi, fletë teknike, manual etj., me dukshmëri publike / vetëm
   për kompani të verifikuara / private.
5. **inspection** – formular i strukturuar sipas seksioneve (motori, hidraulika, transmisioni, shasia,
   gomat/zinxhirët, karroceria …) ose PDF.
6. **sale** – ankand (çmim fillestar, rritje minimale, reserve, Buy Now, kohëzgjatja) ose çmim fiks (i
   negociueshëm ose jo, TVSH neto ose skema e marzhit), pastaj publikimi.

Inserati mund të tërhiqet, të ndryshohet (fushat e çmimit bllokohen pasi ankandi ka oferta) dhe të shënohet
si i shitur.

### Raporti i inspektimit
Faqja `/machines/[id]/inspection` e tregon raportin me vlerësim për seksion. Burimi shfaqet qartë:
**“Seller-provided information”** kur e ka plotësuar shitësi, **“Independent inspection”** vetëm kur raporti
vjen nga inspektor i pavarur dhe administratori e ka konfirmuar.

### Kërkimi dhe krahasimi
- `/marketplace`: kërkim me tekst të plotë, filtra për kategori, prodhues, model, vit, orë, çmim, vend,
  gjendje, ankand/çmim fiks, kompani të verifikuara dhe raport inspektimi; renditje sipas më të rejave,
  përfundimit, çmimit, ofertës më të lartë dhe shikimeve; pamje rrjetë ose listë.
- Kërkimet ruhen dhe blerësi njoftohet kur publikohet një makineri që përputhet.
- `/compare`: deri në 4 makineri krah për krah (prodhuesi, modeli, viti, orët, gjendja, pesha, fuqia,
  çmimi, vendi, statusi i ankandit) nga të dhënat reale.

## Vendimet teknike

- **Lloji i skedarit kontrollohet nga bajtet e para (magic bytes)**, jo nga emri apo MIME-ja e shfletuesit.
  Një skedar HTML ose SVG i riemërtuar `.jpg` refuzohet.
- **Fotot publike** shkojnë në Vercel Blob (CDN, AVIF/WebP); **dokumentet private** ruhen në Postgres dhe
  shkarkohen vetëm përmes `GET /api/files/:id` pas kontrollit të qasjes.
- Kërkimi përdor `tsvector` me konfigurimin `simple`, që modelet si “R 936” ose “TGS 26.480” të mos
  ndryshohen nga gramatika; hyrja e përdoruesit kthehet në kërkim me prefiks pa operatorë të injektueshëm.

## Provat që bëra

- Unit: “detects real file types”, “rejects disguised files (e.g. HTML or SVG renamed to .jpg)”,
  “builds a safe prefix tsquery (no operators can be injected)”, “validates URL filters and ignores garbage”,
  “rejects listing years in the far future and negative hours” – të gjitha kaluan.
- E2E “complete auction workflow”: krijim inserati, specifikime, ngarkim foto me progres, inspektim, cilësime
  ankandi, publikim; blerësi e gjen me kërkim, e shton në krahasim dhe hap inspektimin (“Seller-provided
  information”).
- E2E “private documents are not downloadable by other companies” – kaloi.

## Ku gjendet puna

- `aplikacioni/src/app/seller/listings/` (magjistari, `steps.tsx`)
- `aplikacioni/src/lib/services/listings.ts`, `search.ts`, `storage.ts`, `file-types.ts`
- `aplikacioni/src/lib/categories.ts` (atributet sipas kategorisë)
- `aplikacioni/src/components/client/uploaders.tsx`, `compare.tsx`, `gallery.tsx`

## Çfarë mbetet

Kontroll për viruse në dokumentet e ngarkuara dhe partneritet me inspektorë të pavarur.

## Ndihma nga AI

AI (Claude Code) ndihmoi në implementimin e inserateve, ngarkimeve dhe kërkimit dhe në këtë raport. Testet u
ekzekutuan realisht.
