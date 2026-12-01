# GD Auctions — Java 3 · Arkitektura dhe dizajnimi

**Shkurtesat:** SSR (Server-Side Rendering – renderim në server); ORM (Object-Relational Mapping); UI (User
Interface – ndërfaqja); CDN (Content Delivery Network).

> Raporti përshkruan punën që gjendet në repository. Kodi është ruajtur në Git si një commit i vetëm
> (23.11.2026); testet e përmendura janë ekzekutuar më 1.12.2026.

## Çfarë ndërtova

Arkitektura është përshkruar në detaje te [architecture.md](./architecture.md). Shkurt:

- **Next.js 16 + React 19 + TypeScript** në një projekt të vetëm (`aplikacioni/`). Faqet renderohen në
  server, kështu që sesionet, pyetjet në databazë dhe sekretet nuk dalin kurrë në shfletues.
- **Server Actions** për formularët (krijim inserati, mesazhe, vendime) dhe disa **route handlers JSON**
  për veprimet ku duhet përgjigje e saktë menjëherë: oferta, Buy Now, ngarkime me progres, shkarkime
  dokumentesh dhe puna e planifikuar.
- **Neon PostgreSQL + Drizzle ORM.** Zgjodha Drizzle sepse është afër SQL-së dhe migrimet janë skedarë SQL
  të zakonshëm – aty mund të shtoj edhe trigger-a (p.sh. ofertat e pandryshueshme).
- **Vercel** (rajoni `fra1`, Frankfurt) për publikim, **Vercel Blob** për fotot publike.

## Vendimet teknike

| Vendimi | Arsyeja |
|---|---|
| Drejtuesi WebSocket i Neon (`@neondatabase/serverless` Pool) dhe jo HTTP | ofertat kanë nevojë për transaksion interaktiv me `SELECT … FOR UPDATE`; HTTP nuk e mban bllokimin mes pyetjeve |
| Paratë si centë të plotë në kod, `numeric(14,2)` në databazë | asnjë gabim nga numrat me presje dhjetore |
| Autentifikim i vetë (scrypt + sesione në databazë) | kompanitë hyjnë me email/fjalëkalim; sesionet mund të anulohen nga serveri |
| Dokumentet private në Postgres, fotot në Blob | dokumentet private nuk duhet të kenë kurrë URL publike |
| Gjermanisht si gjuhë standarde + anglisht | tregu është Gjermania; fjalorët `de.ts` / `en.ts` lejojnë gjuhë të tjera |
| Kohët në UTC, shfaqja në Europe/Berlin | ankandet e sakta edhe gjatë ndërrimit të orës verore/dimërore |

## Sistemi i dizajnit

- Ngjyrat: antraciti/e zeza industriale, e bardha, gri e çelur dhe **e verdha e G&D** vetëm si theks
  (butonat kryesorë, statusi “Live”, shiriti i paralajmërimit nën header-in e llogarisë).
- Shkronja të forta për titujt, numra me gjerësi fikse për çmimet (`.num`), hapësira të njëtrajtshme.
- Komponentë të përbashkët në `aplikacioni/src/components/ui.tsx`: Button, Card, Badge, Alert, Input,
  tabela specifikimesh, badge për gjendjen dhe inspektimin.
- Pa gradientë të tepërt dhe pa ilustrime fëminore; fotot reale të makinerive janë elementi kryesor vizual.
- Në telefon: navigim poshtë (për blerësin: Markt, Beobachtet, Meine Gebote, Nachrichten, Konto); në desktop: header me
  navigim sipas rolit.

## Sfidat dhe zgjidhjet

- **Si ta mbyll ankandin pa e hapur dikush faqen?** Vercel Hobby lejon vetëm një cron në ditë. Zgjidhja:
  endpoint i mbrojtur `/api/cron/close-auctions` që thirret nga GitHub Actions çdo 10 minuta, nga Vercel
  Cron një herë në ditë dhe në mënyrë oportuniste pas hapjes së tregut. Pavarësisht kësaj, serveri e
  refuzon çdo ofertë pas orës së mbylljes.
- **Siguria nuk duhet të varet nga middleware.** `src/proxy.ts` vetëm e ridrejton vizitorin pa sesion;
  kontrolli i vërtetë bëhet në çdo faqe, action dhe API.

## Provat që bëra

`npm run typecheck`, `npm run lint` dhe `npm run build` kaluan pa gabime (1.12.2026). Testi e2e
“security headers are set” konfirmon header-at e sigurisë që vendosen në `next.config.ts`.

## Ku gjendet puna

- [architecture.md](./architecture.md)
- `aplikacioni/next.config.ts`, `aplikacioni/src/proxy.ts`, `aplikacioni/src/lib/db/index.ts`
- `aplikacioni/src/components/ui.tsx`, `aplikacioni/src/app/globals.css`

## Ndihma nga AI

AI (Claude Code) ndihmoi në zgjedhjen e arkitekturës, implementimin dhe këtë raport. Vendimet i krahasova me
kërkesat e PRD-së (siguria dhe saktësia e ankandit para animacioneve).
