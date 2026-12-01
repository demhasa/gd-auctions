# GD Auctions — Java 2 · Analiza e kërkesave dhe PRD

**Shkurtesat:** PRD (Product Requirements Document – dokumenti i kërkesave të produktit); MVP (produkti
minimal i përdorshëm); RBAC (Role-Based Access Control – qasje sipas rolit); VIES (sistemi i BE-së për
kontrollin e numrave TVSH).

> Raporti përshkruan punën që gjendet në repository. Kodi është ruajtur në Git si një commit i vetëm
> (23.11.2026); testet e përmendura janë ekzekutuar më 1.12.2026.

## Çfarë bëra

Shkrova [PRD.md](./PRD.md): problemin, rolet, kërkesat funksionale dhe jo-funksionale, çfarë nuk hyn në MVP
dhe kriteret e suksesit. Kërkesat i ndava sipas roleve, sepse çdo rol ka panelin dhe lejet e veta.

## Tri rolet

| Roli | Detyra kryesore |
|---|---|
| Shitës | publikon makineri, cakton ankandin ose çmimin fiks, sheh ofertat, u përgjigjet pyetjeve, vendos për rezultatin |
| Blerës | kërkon, filtron, krahason, oferton, ndjek ankande, dërgon kërkesa blerjeje |
| Administrator | verifikon kompanitë, moderon inseratet, shqyrton aktivitetin e dyshimtë, ndryshon cilësimet |

## Ekranet kryesore (24)

Faqja kryesore, hyrja, regjistrimi, demo login, tregu, detajet e makinerisë/ankandit, paneli i shitësit,
paneli i blerësit, krijimi dhe ndryshimi i inseratit, raporti i inspektimit, historia e ofertave, të
preferuarat, kërkimet e ruajtura, krahasimi, njoftimet, mesazhet, profili i kompanisë, qendra e verifikimit,
paneli i administratorit, cilësimet, ndihma/FAQ, kushtet dhe privatësia.

## MVP – çfarë duhet të funksionojë patjetër

1. Shitësi krijon inseratin me foto dhe inspektim dhe publikon ankandin.
2. Blerësi i verifikuar oferton; serveri kontrollon çdo ofertë dhe nuk lejon që dy oferta të mbishkruajnë
   njëra-tjetrën.
3. Ankandi mbyllet vetë; shitësi e sheh rezultatin dhe vendos; blerësit marrin njoftime.

## Vendimet e rëndësishme në kërkesa

- **Çmimi minimal (reserve):** nëse nuk arrihet, makineria nuk shitet automatikisht – vendos shitësi.
- **Buy Now nuk është blerje e përfunduar:** krijon rezervim dhe transaksion “në pritje të marrëveshjes”.
- **Verifikimi është manual:** kontrolli VIES i numrit TVSH tregohet vetëm si ndihmë për administratorin.
- **Simbolet e besimit** shfaqen vetëm kur janë të vërteta (p.sh. “Verified Company” vetëm pas miratimit).
- **Kontaktet e shitësit** nuk shfaqen publikisht; ndahen sipas preferencës së shitësit ose pas shitjes.

## Çfarë e lamë për më vonë

Pagesat e integruara dhe abonimet. Arkitektura i lejon më vonë, por MVP-ja nuk tarifon askënd.

## Si e provoj?

| Kërkesa | Si kontrollohet |
|---|---|
| Blerësi i paverifikuar nuk oferton | test unit “rejects unverified companies”, test integrimi |
| Shitësi nuk oferton te vetja | test unit “prevents self-bidding…”, test e2e “seller accounts cannot bid through the API” |
| Reserve i paarritur nuk shitet | test unit “reserve not met is never auto-sold”, test integrimi për mbylljen |
| Dy blerës nuk rezervojnë të njëjtën makineri | test integrimi “prevents two buyers from reserving the same fixed-price machine simultaneously” |
| Rrjedha e plotë | test e2e “complete auction workflow” |

Të gjitha këto teste kaluan më 1.12.2026 ([testing.md](./testing.md)).

## Ku gjendet puna

- [PRD.md](./PRD.md), [project-plan.md](./project-plan.md)
- Rregullat e ankandit në kod: `aplikacioni/src/lib/auctions/rules.ts`

## Ndihma nga AI

AI (Claude Code) ndihmoi në formulimin e kërkesave, në implementim dhe në shkrimin e raportit. Lidhjen mes
kërkesave dhe testeve e kontrollova me emrat realë të testeve në repository.
