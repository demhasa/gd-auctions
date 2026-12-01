# GD Auctions — Java 8 · Sistemi i ankandit

**Shkurtesat:** UTC (koha universale); idempotencë (i njëjti veprim i dërguar dy herë ka efekt vetëm një herë).

> Raporti përshkruan punën që gjendet në repository. Kodi është ruajtur në Git si një commit i vetëm
> (23.11.2026); korrigjimi i kohës së ofertave dhe testet janë nga 1.12.2026.

## Çfarë ndërtova

### Ankandi
Çdo ankand ka çmim fillestar, rritje minimale, reserve opsional, Buy Now opsional, fillim, mbarim, status,
histori ofertash, numër ofertuesish dhe kompaninë shitëse. Blerësit i shohin ofertuesit si “Bidder 1”,
“Bidder 2” (emrat i sheh vetëm shitësi), dhe shuma e reserve nuk u dërgohet kurrë blerësve – vetëm “arritur /
pa arritur”.

### Si përpunohet një ofertë (`src/lib/auctions/engine.ts`)
Gjithçka ndodh në **një transaksion**:

1. `SELECT … FOR UPDATE` mbi ankandin – ofertat paralele presin në radhë.
2. Kontrolli i çelësit të idempotencës – klikimi i dyfishtë kthen ofertën e parë.
3. Ora e serverit (`clock_timestamp()`), jo ora e klientit.
4. `validateBid()`: ankandi aktiv dhe i filluar, jo i mbyllur, kompania blerëse e verifikuar, jo shitësi, shuma
   ≥ minimumi, ofertuesi nuk është tashmë i pari, shumë e pazakontë kërkon konfirmim.
5. **Anti-sniping:** ofertë në 120 sekondat e fundit e zgjat ankandin në “tani + 120 s” (të dyja
   konfigurohen nga administratori; rregulli u shpjegohet përdoruesve te “Auktionsregeln”).
6. Ruhet oferta e pandryshueshme, përditësohet ankandi dhe krijohen njoftimet (ofertë e re për shitësin,
   “je tejkaluar” për ofertuesin e mëparshëm, “reserve u arrit”) – në të njëjtin transaksion.

Ofertat ruhen si centë të plotë; asnjë llogaritje me numra me presje.

### Mbyllja
`closeExpiredAuctions()` mbyll ankandet e skaduara dhe cakton rezultatin: `NO_BIDS`, `RESERVE_MET`,
`RESERVE_NOT_MET`. **Makineria nuk shitet kurrë automatikisht:** shitësi shtyp “pranoj” ose “refuzoj”.
Pranimi krijon rezervim dhe transaksion `PENDING_AGREEMENT` dhe i ndan kontaktet mes palëve. Mbyllja thirret
nga GitHub Actions çdo 10 minuta, Vercel Cron një herë në ditë dhe pas hapjes së tregut (me kufizim).

### Çmimi fiks dhe Buy Now
- Blerësi dërgon kërkesë blerjeje ose ofertë (nëse çmimi është i negociueshëm) ose kërkon informacion.
- Shitësi pranon / refuzon / kërkon informacion. Pranimi e rezervon makinerinë.
- Indeksi unik `reservations_one_active` siguron që **dy blerës nuk e rezervojnë dot njëkohësisht të njëjtën
  makineri**.
- Buy Now në ankand e mbyll ankandin dhe e rezervon makinerinë, por ndërfaqja thotë qartë që kjo **nuk** është
  blerje e përfunduar – kontrata lidhet mes palëve.

## Sfida kryesore: oferta njëkohësisht

Si e di që dy oferta në të njëjtin milisekond nuk e mbishkruajnë njëra-tjetrën? Me teste në PostgreSQL real:

- 6 blerës ofertojnë **të njëjtën shumë njëkohësisht** → saktësisht një pranohet, pesë marrin `TOO_LOW`.
- 6 blerës ofertojnë **shuma të ndryshme njëkohësisht** → historia duhet të rritet rreptësisht.

Testi i dytë zbuloi një gabim real: koha e ofertës merrej nga fillimi i transaksionit (`now()`), jo nga
momenti i futjes, kështu që një ofertë që kishte pritur bllokimin dukej “më e hershme” se oferta para saj. E
rregullova me migrimin 0004 (`clock_timestamp()`) – detajet te [java-05.md](./java-05.md). Pas kësaj testi
kaloi tri herë rresht.

## Provat që bëra (1.12.2026)

- **Unit (rregullat):** minimumi, rritja, vetë-ofertimi, kompani të paverifikuara/pezulluara, para fillimit,
  pas mbylljes, shuma të pavlefshme, konfirmimi i ofertave të larta, anti-sniping (brenda/jashtë dritares, i
  çaktivizuar, nuk e shkurton kurrë ankandin), rezultati, faza – të gjitha kaluan.
- **Integrim (11/11):** sekuenca e vlefshme me njoftime, idempotenca paralele, oferta të njëjta dhe të
  ndryshme paralelisht, anti-sniping, mbyllja vetëm një herë pa shitje nën reserve, pranimi nga shitësi, Buy
  Now, historia e pandryshueshme, rezervimi i njëkohshëm.
- **E2E:** rrjedha e plotë deri te mbyllja nga cron dhe pranimi i shitësit.

## Ku gjendet puna

- `aplikacioni/src/lib/auctions/rules.ts` (funksione të pastra), `engine.ts` (transaksionet)
- `aplikacioni/src/app/api/auctions/[id]/` (bids, buy-now, gjendja), `…/api/cron/close-auctions/`
- `aplikacioni/src/components/client/bid-panel.tsx`
- `.github/workflows/close-auctions.yml`
- `aplikacioni/tests/unit/auction-rules.test.ts`, `aplikacioni/tests/integration/auction-engine.test.ts`

## Çfarë mbetet

Njoftime “push” në telefon (tani njoftimet janë në aplikacion dhe me email kur konfigurohet Resend).

## Ndihma nga AI

AI (Claude Code) ndihmoi në motorin e ankandit, në analizën e gabimit të konkurrencës dhe në këtë raport.
Testet u ekzekutuan realisht.
