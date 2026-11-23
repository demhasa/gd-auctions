import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "GD Auctions — B2B Heavy Machinery Marketplace",
    short_name: "GD Auctions",
    description: "The B2B Marketplace for Heavy Machinery. Der digitale Marktplatz für Baumaschinen und Nutzfahrzeuge.",
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "portrait-primary",
    background_color: "#15171a",
    theme_color: "#15171a",
    lang: "en",
    categories: ["business", "shopping"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Marketplace", url: "/marketplace", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Live auctions", url: "/marketplace?saleType=AUCTION&sort=ending", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Messages", url: "/messages", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
    screenshots: [
      { src: "/images/screenshots/mobile-marketplace.png", sizes: "780x1688", type: "image/png", form_factor: "narrow", label: "Marketplace" },
      { src: "/images/screenshots/desktop-machine.png", sizes: "1440x900", type: "image/png", form_factor: "wide", label: "Live auction" },
    ],
  };
}
