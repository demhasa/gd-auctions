import type { Metadata, Viewport } from "next";
import { Archivo, Inter } from "next/font/google";
import { getI18n } from "@/lib/i18n";
import { I18nProvider } from "@/lib/i18n/client";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { PwaManager } from "@/components/client/pwa";
import "./globals.css";

const inter = Inter({ subsets: ["latin", "latin-ext"], variable: "--font-inter", display: "swap" });
const archivo = Archivo({ subsets: ["latin", "latin-ext"], axes: ["wdth"], variable: "--font-archivo", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return {
    metadataBase: new URL(process.env.APP_URL ?? "https://gd-auctions.vercel.app"),
    title: { default: t.meta.title, template: "%s · GD Auctions" },
    description: t.meta.description,
    applicationName: "GD Auctions",
    // "default" gives the installed iOS app a solid status bar and starts the page BELOW it.
    // ("black-translucent" drew the page under the status bar / notch and hid the header's logo and
    // notification bell; its white status-bar text was also invisible on the white header.)
    appleWebApp: { capable: true, title: "GD Auctions", statusBarStyle: "default" },
    formatDetection: { telephone: false },
    openGraph: { title: t.meta.title, description: t.meta.description, images: ["/images/og.jpg"], type: "website" },
    icons: {
      icon: [
        { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
        { url: "/icons/icon.svg", type: "image/svg+xml" },
      ],
      apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
    },
  };
}

export const viewport: Viewport = {
  themeColor: "#15171a",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { t, locale } = await getI18n();
  return (
    <html lang={locale} className={`${inter.variable} ${archivo.variable}`} data-scroll-behavior="smooth">
      <body className="flex min-h-dvh flex-col">
        <I18nProvider t={t} locale={locale}>
          <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[70] focus:rounded-md focus:bg-brand focus:px-3 focus:py-2 focus:text-sm focus:font-semibold">
            Skip to content
          </a>
          <SiteHeader />
          <main id="main" className="flex-1">
            {children}
          </main>
          <SiteFooter />
          <PwaManager />
        </I18nProvider>
      </body>
    </html>
  );
}
