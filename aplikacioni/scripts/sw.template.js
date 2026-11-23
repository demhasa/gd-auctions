/* GD Auctions service worker — generated from scripts/sw.template.js by scripts/build-sw.mjs.
 *
 * Caching rules (security and correctness first):
 *  - HTML pages and /api/* are NEVER cached: they contain session data and live prices.
 *    Navigations are network-only; when offline, a static offline page is shown.
 *  - Bids can never be queued offline — POST requests are not intercepted at all.
 *  - Only public, immutable or public static assets are cached.
 */
const VERSION = "__VERSION__";
const STATIC_CACHE = `gda-static-${VERSION}`;
const ASSET_CACHE = "gda-assets-v1";
const PRECACHE = [
  "/offline.html",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/favicon-32.png",
  "/brand/gd-mark-yellow.svg",
];
const MAX_ASSETS = 150;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(STATIC_CACHE).then((cache) => cache.addAll(PRECACHE)));
  // Do NOT skipWaiting automatically: the page asks the user before activating an update.
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("gda-static-") && k !== STATIC_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

async function cacheFirst(request) {
  const cache = await caches.open(ASSET_CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok && res.type !== "opaqueredirect") {
    cache.put(request, res.clone()).then(() => trim(ASSET_CACHE, MAX_ASSETS));
  }
  return res;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(ASSET_CACHE);
  const hit = await cache.match(request);
  const network = fetch(request)
    .then((res) => {
      if (res.ok) cache.put(request, res.clone()).then(() => trim(ASSET_CACHE, MAX_ASSETS));
      return res;
    })
    .catch(() => hit);
  return hit || network;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return; // bids, uploads, forms: always straight to the network
  const url = new URL(req.url);

  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match("/offline.html")));
    return;
  }
  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith("/api/")) return; // live data: never cached
    if (url.pathname.startsWith("/_next/static/")) return event.respondWith(cacheFirst(req));
    if (url.pathname.startsWith("/_next/image") || /^\/(images|brand|icons)\//.test(url.pathname)) {
      return event.respondWith(staleWhileRevalidate(req));
    }
    return;
  }
  if (url.hostname.endsWith(".public.blob.vercel-storage.com")) {
    event.respondWith(cacheFirst(req)); // listing photos have unique, immutable URLs
  }
});
