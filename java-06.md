# GD Auctions — Java 6 · Autentifikimi dhe rolet

**Shkurtesat:** RBAC (qasje sipas rolit); CSRF (Cross-Site Request Forgery – kërkesë e falsifikuar nga një
faqe tjetër); VIES (sistemi i BE-së për numrat TVSH).

> Raporti përshkruan punën që gjendet në repository. Kodi është ruajtur në Git si një commit i vetëm
> (23.11.2026); testet e përmendura janë ekzekutuar më 1.12.2026.

## Çfarë ndërtova

### Hyrja dhe sesionet
- Regjistrim kompanie me të dhëna biznesi (emri ligjor, adresa, shteti, VAT ID, regjistri tregtar, personi i
  kontaktit, email, telefon, web) dhe zgjedhja e rolit: shitës ose blerës.
- Fjalëkalimet ruhen me **scrypt** (kripë e rastësishme, krahasim në kohë konstante).
- Sesioni është një token i rastësishëm 32-bajtësh në cookie `gda_session` (HttpOnly, SameSite=Lax, Secure
  në prodhim, 7 ditë). Në databazë ruhet vetëm **hash-i SHA-256** i token-it.
- Dalja, ndryshimi i fjalëkalimit dhe “dil nga pajisjet e tjera”.
- Kufizime: 10 tentativa për email dhe 30 për IP në 15 minuta; regjistrimi 5 në orë për IP.

### Rolet
| Roli | Ku hyn |
|---|---|
| Blerës | `/buyer/**`, ofertat, kërkesat, të preferuarat, kërkimet e ruajtura |
| Shitës | `/seller/**`, inseratet e veta, ngarkimet, vendimet |
| Administrator | `/admin/**` |

Kontrolli bëhet **në server** në çdo faqe, action dhe API (`src/lib/auth/guards.ts`). `src/proxy.ts` vetëm e
dërgon vizitorin pa sesion te hyrja. Pronësia kontrollohet brenda pyetjes SQL, kështu që ndryshimi i ID-së në
URL ose në formular nuk jep qasje në të dhënat e një kompanie tjetër.

### Verifikimi i kompanive
Statuset `UNVERIFIED → PENDING_REVIEW → VERIFIED / REJECTED`, plus `SUSPENDED`. Kompania dërgon dokumente në
`/verification`; administratori i sheh në `/admin/companies/[id]`, mund të bëjë kontroll VIES dhe vendos.
Rezultati i VIES shfaqet vetëm si informacion – nuk e verifikon kompaninë automatikisht. Vetëm kompanitë
`VERIFIED` mund të ofertojnë. Badge “Verified Company” shfaqet vetëm pas miratimit.

### Demo login
`/demo` ka dy butona të mëdhenj – **Als Verkäufer anmelden** dhe **Als Käufer anmelden** – plus blerësin e
dytë për oferta konkurruese. Llogaritë janë të shënuara `is_demo` dhe hyjnë vetëm nga kjo faqe (jo me
fjalëkalim në `/login`). Faqja tregon qartë që janë llogari demonstrimi. Kredencialet e administratorit nuk
shfaqen askund.

## Sfidat dhe zgjidhjet

- **Mos zbulo cilat email-e ekzistojnë:** kur email-i nuk ekziston, fjalëkalimi krahasohet me një hash fals,
  që koha e përgjigjes të jetë e njëjtë.
- **CSRF:** server actions kanë kontrollin e origjinës nga Next.js; API-të që ndryshojnë të dhëna kërkojnë që
  header-i `Origin` të jetë i njëjtë me aplikacionin.

## Provat që bëra (e2e, 1.12.2026)

| Testi | Rezultati |
|---|---|
| “private areas redirect anonymous visitors to sign-in” | ✅ |
| “roles cannot reach each other's areas by changing the URL” | ✅ |
| “a seller cannot manage another company's listing” | ✅ |
| “bidding API: authentication, CSRF origin check and server-side validation” | ✅ (401 pa hyrje, 403 me Origin të huaj) |
| “seller accounts cannot bid through the API” | ✅ |
| Smoke test: blerësi te `/seller` → `/buyer`, te `/admin` → `/`; shitësi te `/buyer` → `/seller` | ✅ |

Gjatë testimit vura re edhe që kufizimi i demo login-it funksionon: pas shumë hyrjeve nga e njëjta IP (smoke
test + screenshot + e2e), hyrja e radhës u refuzua derisa kaloi dritarja 10-minutëshe.

## Ku gjendet puna

- `aplikacioni/src/lib/auth/` (password, session, guards)
- `aplikacioni/src/lib/actions/auth.ts`, `aplikacioni/src/lib/services/companies.ts`, `…/vies.ts`
- `aplikacioni/src/app/demo/`, `…/login/`, `…/register/`, `…/verification/`, `…/admin/companies/`

## Çfarë mbetet

Verifikimi i adresës së email-it dhe autentifikimi me dy faktorë nuk janë implementuar ende.

## Ndihma nga AI

AI (Claude Code) ndihmoi në implementimin e autentifikimit, roleve dhe këtij raporti. Testet e sigurisë u
ekzekutuan realisht.
