import Link from "next/link";
import { Bell, ChevronDown, LogOut, MessageSquare, Search } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { getI18n } from "@/lib/i18n";
import { logout } from "@/lib/actions/auth";
import { setLocale } from "@/lib/actions/locale";
import { unreadCount } from "@/lib/services/notifications";
import { unreadMessageCount } from "@/lib/services/messaging";
import { Logo } from "./brand";
import { MobileTabBar, type Tab } from "./client/tab-bar";
import { Badge, ButtonLink, CompanyAvatar, Container, cn } from "./ui";

export async function SiteHeader() {
  const [{ t, locale }, session] = await Promise.all([getI18n(), getSession()]);
  const [notifications, messages] = session
    ? await Promise.all([unreadCount(session.user.id), session.company ? unreadMessageCount(session.company.id) : 0])
    : [0, 0];
  const role = session?.user.platformRole === "ADMIN" ? "ADMIN" : (session?.company?.role ?? null);

  const nav: { href: string; label: string }[] =
    role === "SELLER"
      ? [
          { href: "/seller", label: t.nav.dashboard },
          { href: "/seller/listings", label: t.nav.listings },
          { href: "/seller/requests", label: t.nav.requests },
          { href: "/marketplace", label: t.nav.marketplace },
        ]
      : role === "BUYER"
        ? [
            { href: "/marketplace", label: t.nav.marketplace },
            { href: "/marketplace?saleType=AUCTION&sort=ending", label: t.nav.auctions },
            { href: "/buyer/watchlist", label: t.nav.watchlist },
            { href: "/buyer/bids", label: t.nav.myBids },
          ]
        : role === "ADMIN"
          ? [
              { href: "/admin", label: t.nav.admin },
              { href: "/marketplace", label: t.nav.marketplace },
            ]
          : [
              { href: "/marketplace", label: t.nav.marketplace },
              { href: "/marketplace?saleType=AUCTION&sort=ending", label: t.nav.auctions },
              { href: "/#how", label: t.nav.howItWorks },
              { href: "/help", label: t.nav.help },
            ];

  const tabs: Tab[] =
    role === "SELLER"
      ? [
          { href: "/seller", label: t.nav.home, icon: "LayoutDashboard" },
          { href: "/seller/listings", label: t.nav.listings, icon: "Truck", match: ["/seller/listings"] },
          { href: "/seller/listings/new", label: t.nav.newListing, icon: "PlusSquare" },
          { href: "/messages", label: t.nav.messages, icon: "MessageSquare", badge: messages },
          { href: "/account", label: t.nav.account, icon: "User", match: ["/company", "/settings", "/verification", "/notifications"] },
        ]
      : role === "BUYER"
        ? [
            { href: "/marketplace", label: t.nav.market, icon: "Search", match: ["/machines", "/compare"] },
            { href: "/buyer/watchlist", label: t.nav.watchlist, icon: "Heart", match: ["/buyer/favorites", "/favorites"] },
            { href: "/buyer/bids", label: t.nav.myBids, icon: "Gavel", match: ["/buyer"] },
            { href: "/messages", label: t.nav.messages, icon: "MessageSquare", badge: messages },
            { href: "/account", label: t.nav.account, icon: "User", badge: notifications, match: ["/company", "/settings", "/verification", "/notifications", "/saved-searches"] },
          ]
        : role === "ADMIN"
          ? [
              { href: "/admin", label: t.nav.admin, icon: "Shield" },
              { href: "/marketplace", label: t.nav.market, icon: "Search" },
              { href: "/notifications", label: t.nav.notifications, icon: "Bell", badge: notifications },
              { href: "/account", label: t.nav.account, icon: "User", match: ["/settings"] },
            ]
          : [
              { href: "/", label: t.nav.home, icon: "Home" },
              { href: "/marketplace", label: t.nav.market, icon: "Search", match: ["/machines", "/compare"] },
              { href: "/demo", label: "Demo", icon: "Gavel" },
              { href: "/login", label: t.nav.login, icon: "LogIn", match: ["/register"] },
            ];

  return (
    <>
      <header className="safe-top safe-x sticky top-0 z-40 border-b border-ink-150/80 bg-white/90 backdrop-blur-md">
        <Container className="flex h-16 items-center gap-6">
          <Logo />
          <nav aria-label="Primary" className="hidden flex-1 items-center gap-1 md:flex">
            {nav.map((item) => (
              <Link key={item.href} href={item.href} className="rounded-md px-3 py-2 text-[14px] font-medium text-ink-600 transition hover:bg-ink-50 hover:text-ink-950">
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1.5 md:ml-0">
            <Link href="/marketplace" className="grid size-10 place-items-center rounded-lg text-ink-600 hover:bg-ink-50 md:hidden" aria-label={t.common.search}>
              <Search className="size-5" />
            </Link>
            <form action={setLocale} className="hidden sm:block">
              <input type="hidden" name="locale" value={locale === "en" ? "de" : "en"} />
              <button
                type="submit"
                className="h-9 rounded-md border border-ink-200 px-2.5 text-[12px] font-semibold tracking-wide text-ink-700 hover:border-ink-300 hover:bg-ink-50"
                title={t.common.language}
                aria-label={`${t.common.language}: ${locale === "en" ? t.common.german : t.common.english}`}
              >
                <span className={cn(locale === "en" && "text-ink-950")}>EN</span>
                <span className="mx-1 text-ink-300">/</span>
                <span className={cn(locale === "de" && "text-ink-950")}>DE</span>
              </button>
            </form>
            {session ? (
              <>
                {session.company && (
                  <Link href="/messages" className="relative hidden size-10 place-items-center rounded-lg text-ink-600 hover:bg-ink-50 md:grid" aria-label={t.nav.messages}>
                    <MessageSquare className="size-5" />
                    {messages > 0 && <Dot n={messages} />}
                  </Link>
                )}
                <Link href="/notifications" className="relative grid size-10 place-items-center rounded-lg text-ink-600 hover:bg-ink-50" aria-label={t.nav.notifications}>
                  <Bell className="size-5" />
                  {notifications > 0 && <Dot n={notifications} />}
                </Link>
                <details className="group relative hidden md:block">
                  <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg py-1 pr-2 pl-1 hover:bg-ink-50 [&::-webkit-details-marker]:hidden">
                    <CompanyAvatar name={session.company?.legalName ?? session.user.fullName} logoUrl={session.company?.logoUrl} size={32} />
                    <span className="hidden max-w-[180px] flex-col text-left leading-tight lg:flex">
                      <span className="truncate text-[13px] font-semibold text-ink-950">{session.company?.legalName ?? session.user.fullName}</span>
                      <span className="truncate text-[11.5px] text-ink-500">{session.user.fullName}</span>
                    </span>
                    <ChevronDown className="size-4 text-ink-400 transition group-open:rotate-180" />
                  </summary>
                  <AccountMenu session={session} t={t} />
                </details>
              </>
            ) : (
              <div className="hidden items-center gap-2 md:flex">
                <ButtonLink href="/login" variant="ghost">
                  {t.nav.login}
                </ButtonLink>
                <ButtonLink href="/register" variant="brand">
                  {t.nav.register}
                </ButtonLink>
              </div>
            )}
          </div>
        </Container>
        {session?.user.isDemo && (
          <div className="hazard h-1" aria-hidden title={t.auth.demoNotice} />
        )}
      </header>
      <MobileTabBar tabs={tabs} />
    </>
  );
}

function Dot({ n }: { n: number }) {
  return (
    <span className="num absolute top-1.5 right-1.5 grid min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] leading-4 font-bold text-white ring-2 ring-white">
      {n > 9 ? "9+" : n}
    </span>
  );
}

type T = Awaited<ReturnType<typeof getI18n>>["t"];
type S = NonNullable<Awaited<ReturnType<typeof getSession>>>;

export function accountLinks(session: S, t: T) {
  const role = session.user.platformRole === "ADMIN" ? "ADMIN" : session.company?.role;
  const links =
    role === "SELLER"
      ? [
          { href: "/seller", label: t.nav.dashboard },
          { href: "/seller/listings", label: t.nav.listings },
          { href: "/seller/requests", label: t.nav.requests },
          { href: "/seller/sales", label: t.seller.salesHistory },
          { href: "/messages", label: t.nav.messages },
        ]
      : role === "BUYER"
        ? [
            { href: "/buyer", label: t.nav.dashboard },
            { href: "/buyer/bids", label: t.nav.myBids },
            { href: "/buyer/watchlist", label: t.nav.watchlist },
            { href: "/buyer/favorites", label: t.nav.favorites },
            { href: "/buyer/purchases", label: t.nav.purchases },
            { href: "/saved-searches", label: t.nav.savedSearches },
            { href: "/compare", label: t.nav.compare },
            { href: "/messages", label: t.nav.messages },
          ]
        : [{ href: "/admin", label: t.nav.admin }];
  const companyLinks = session.company
    ? [
        { href: "/company", label: t.nav.company },
        { href: "/verification", label: t.nav.verification },
      ]
    : [];
  return [...links, { href: "/notifications", label: t.nav.notifications }, ...companyLinks, { href: "/settings", label: t.nav.settings }];
}

function AccountMenu({ session, t }: { session: S; t: T }) {
  const links = accountLinks(session, t);
  return (
    <div className="absolute right-0 mt-2 w-64 overflow-hidden rounded-xl border border-ink-150 bg-white py-1.5 shadow-[var(--shadow-lift)]">
      <div className="border-b border-ink-100 px-4 pt-2 pb-3">
        <p className="truncate text-sm font-semibold text-ink-950">{session.user.fullName}</p>
        <p className="truncate text-xs text-ink-500">{session.user.email}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {session.company && (
            <Badge tone={session.company.verificationStatus === "VERIFIED" ? "success" : "warning"}>
              {t.status.verification[session.company.verificationStatus as keyof typeof t.status.verification]}
            </Badge>
          )}
          {session.user.isDemo && <Badge tone="brand">{t.common.demoAccount}</Badge>}
        </div>
      </div>
      {links.map((l) => (
        <Link key={l.href} href={l.href} className="block px-4 py-2 text-sm text-ink-700 hover:bg-ink-50 hover:text-ink-950">
          {l.label}
        </Link>
      ))}
      <form action={logout} className="mt-1 border-t border-ink-100 pt-1">
        <button type="submit" className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-ink-700 hover:bg-ink-50 hover:text-danger">
          <LogOut className="size-4" /> {t.nav.logout}
        </button>
      </form>
    </div>
  );
}
