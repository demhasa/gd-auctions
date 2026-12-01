# GD Auctions — Java 5 · Baza e të dhënave

**Shkurtesat:** ORM (Object-Relational Mapping); UTC (koha universale); GDPR (rregullorja e BE-së për
mbrojtjen e të dhënave).

> Raporti përshkruan punën që gjendet në repository. Kodi është ruajtur në Git si një commit i vetëm
> (23.11.2026); migrimi 0004 dhe testet e përmendura janë nga 1.12.2026.

## Çfarë ndërtova

Krijova një projekt të veçantë **Neon PostgreSQL** për GD Auctions (nuk e prek databazën e RideShare).
Skema është në `aplikacioni/src/lib/db/schema.ts` me **Drizzle ORM** dhe ka **35 tabela**, p.sh.:
`companies`, `company_members`, `users`, `sessions`, `machinery`, `machinery_attributes`,
`machinery_images`, `machinery_documents`, `inspections`, `auctions`, `bids`, `purchase_requests`,
`reservations`, `transactions`, `notifications`, `messages`, `audit_logs`, `suspicious_activity`,
`platform_settings`. Përshkrimi i plotë: [database.md](./database.md).

## Vendimet teknike

- **Çelësa UUID**, **timestamptz në UTC**, **paratë `numeric(14,2)`**.
- **Statuset me CHECK constraints** (p.sh. gjendja `VERY_GOOD … PARTS_DONOR`, statusi i kompanisë
  `UNVERIFIED … SUSPENDED`). Databaza vetë refuzon vlera të gabuara.
- **Specifikime fleksibile:** të dhënat sipas kategorisë ruhen si rreshta `machinery_attributes`
  (çelës/vlerë), kështu që një kategori e re nuk kërkon ndryshim të skemës.
- **Disa përdorues për kompani** përmes `company_members`.
- **Rregullat më të rëndësishme janë në databazë**, jo vetëm në kod:
  - trigger që i bën ofertat të pandryshueshme (pa UPDATE/DELETE);
  - trigger që e vendos kohën e ofertës nga serveri;
  - regjistri i auditimit vetëm për shtim;
  - indekse unike të pjesshme: një ankand aktiv për makineri, një rezervim aktiv për makineri, një kërkesë
    e hapur për blerës dhe makineri, asnjë dy oferta me të njëjtën shumë në një ankand.
- **Kërkim me tekst të plotë:** kolonë e gjeneruar `search_vector` me indeks GIN.

## Migrimet

| Migrimi | Çfarë bën |
|---|---|
| 0000 | të gjitha tabelat, kufizimet dhe indekset |
| 0001 | trigger-at për ofertat dhe auditimin |
| 0002 | `sale_settings` për draftet |
| 0003 | lejon pseudonimizimin (GDPR) pa prishur historinë |
| 0004 | koha e ofertës me `clock_timestamp()` (shih më poshtë) |

## Sfida: koha e ofertave nën konkurrencë

Testi i integrimit “keeps a consistent, strictly increasing history under concurrent different bids” dështoi
(“expected 47000 to be greater than or equal to 50000”). E analizova shkakun:

- trigger-i e vendoste `created_at := now()`;
- në PostgreSQL `now()` është koha kur **fillon transaksioni**, jo kur ekzekutohet rreshti;
- dy oferta paralele: transaksioni B fillon i pari, por pret bllokimin e rreshtit; transaksioni A fut ofertën
  50 000. Pastaj B fut ofertën e vet, por me kohë më të hershme se A. Renditja sipas kohës del e gabuar.

**Zgjidhja:** migrimi `0004_bid_clock_timestamp.sql` përdor `clock_timestamp()` (koha reale e ekzekutimit,
pas marrjes së bllokimit). E njëjta gjë vlen për kontrollin “a është ankandi ende i hapur” në `dbNow()`.
Pas ndryshimit testi kaloi **tri herë rresht** (11/11).

## Të dhënat demo (seed)

`npm run db:seed -- --reset` krijon kompanitë Muster Maschinenhandel (shitës), G&D Baumaschinen (blerës),
Huber Tiefbau (blerës i dytë) dhe tri kompani të tjera (njëra në pritje të verifikimit), administratorin nga
variablat e mjedisit dhe 13 makineri (Liebherr R 936, CAT 320 GC, Takeuchi TB290, Mercedes-Benz Arocs, MAN TGS,
DAF XF, Bomag, Wirtgen …) me ankande aktive, të ardhshme dhe të mbyllura. Kohët llogariten nga “tani”, prandaj
para dorëzimit seed-i ekzekutohet përsëri që ankandet të jenë aktive.

## Provat që bëra

- Migrimet u aplikuan në Neon (`npm run db:migrate`: “Migrations applied”).
- Testet e integrimit me PostgreSQL real: 11/11, tri ekzekutime rresht.
- Kontroll me SQL i çelësave të huaj dhe rregullave `ON DELETE` (CASCADE / RESTRICT / SET NULL).

## Ku gjendet puna

- `aplikacioni/src/lib/db/schema.ts`, `aplikacioni/database/migrations/`, `aplikacioni/database/seed.ts`
- [database.md](./database.md)

## Ndihma nga AI

AI (Claude Code) ndihmoi në dizajnin e skemës, në gjetjen e shkakut të gabimit me kohën dhe në këtë raport.
Rezultatet e testeve janë nga ekzekutimet reale.
