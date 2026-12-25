// The build stamps every ?v= and the shell cache name from the file contents (stamp_asset_versions).
const SHELL_CACHE = "listen2quran-shell-253c137f";
const DATA_CACHE = "listen2quran-data-v3";
const SHELL_ASSETS = [
  "/", "/css/style.css?v=80edfb18", "/js/app.js?v=62484972",
  "/assets/logo.png?v=4ba6ff78", "/assets/favicon.png?v=befab633", "/assets/hero-banner.webp?v=58016043",
];

const hasType = (res, type) => res.ok && (res.headers.get("content-type") || "").toLowerCase().includes(type);

async function fetchAndCache(e, cacheName, { key = e.request, canCache = (res) => res.ok } = {}) {
  const res = await fetch(e.request);
  // Redirected responses are rejected by browsers when replayed for a navigation, so never store them.
  if (canCache(res) && !res.redirected) {
    const copy = res.clone();
    e.waitUntil(caches.open(cacheName).then((c) => c.put(key, copy)).catch(() => {}));
  }
  return res;
}
const cached = async (key, cacheName) => (await caches.open(cacheName)).match(key);
const cacheFirst = async (e, cacheName, opts) =>
  (await cached(e.request, cacheName)) || fetchAndCache(e, cacheName, opts);
const networkFirst = (e, opts) =>
  fetchAndCache(e, SHELL_CACHE, opts).catch(async () => (await cached(opts?.key || e.request, SHELL_CACHE)) || Response.error());

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL_ASSETS)).catch(() => {}).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL_CACHE && k !== DATA_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const { request } = e;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== "GET" || origin !== self.location.origin) return;
  const json = { canCache: (res) => hasType(res, "application/json") };

  // Uthmani text never changes: cache-first, zero repeat requests.
  if (pathname.startsWith("/api/v1/text/")) {
    e.respondWith(cacheFirst(e, DATA_CACHE, json));
  // Timing: instant from cache, refreshed quietly in the background.
  } else if (pathname.startsWith("/timing/")) {
    const fresh = fetchAndCache(e, DATA_CACHE, json);
    e.waitUntil(fresh.catch(() => {}));
    e.respondWith(cached(request, DATA_CACHE).then((hit) => hit || fresh));
  // Audio, analytics and the rest of the API go straight to the network.
  } else if (/^\/(api\/v1|audio|cdn-cgi)\//.test(pathname)) {
    return;
  } else if (/^\/(css|js|assets)\//.test(pathname)) {
    e.respondWith(cacheFirst(e, SHELL_CACHE));
  // Every app route shares one shell ("/"); the API docs page is a separate document.
  } else if (request.mode === "navigate") {
    const key = /^\/docs(\.html)?$/.test(pathname) ? "/docs" : "/";
    e.respondWith(networkFirst(e, { key, canCache: (res) => hasType(res, "text/html") }));
  } else {
    e.respondWith(networkFirst(e));
  }
});
