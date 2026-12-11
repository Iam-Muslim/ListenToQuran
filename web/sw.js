const SHELL_CACHE = "listen2quran-shell-v117";
const DATA_CACHE = "listen2quran-data-v2";
const SHELL_ASSETS = [
  "/", "/index.html", "/css/style.css?v=105", "/js/app.js?v=117",
  "/assets/logo.png?v=71", "/assets/favicon.png?v=71", "/assets/hero-banner.webp?v=71"
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL_ASSETS).catch(() => {})).then(() => self.skipWaiting())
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
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;

  // Cache-First for immutable Uthmani surah text and synced timing JSONs (0 repeat network round-trips)
  if (url.pathname.startsWith("/api/v1/text/") || url.pathname.startsWith("/timing/")) {
    e.respondWith(
      caches.open(DATA_CACHE).then((cache) =>
        cache.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
          if (res.ok) cache.put(e.request, res.clone());
          return res;
        }))
      )
    );
    return;
  }

  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/audio/")) return;

  // Cache-First for versioned static assets (zero redundant reloads/round-trips)
  if (url.pathname.startsWith("/css/") || url.pathname.startsWith("/js/") || url.pathname.startsWith("/assets/")) {
    e.respondWith(
      caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(SHELL_CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      }))
    );
    return;
  }

  // Network-First for SPA HTML navigations; cache single app shell under /index.html
  if (e.request.mode === "navigate") {
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          const ct = (res.headers.get("content-type") || "").toLowerCase();
          if (res.ok && ct.includes("text/html")) {
            const copy = res.clone();
            const isStandalone = url.pathname === "/docs.html" || url.pathname === "/privacy-policy.html";
            caches.open(SHELL_CACHE).then((c) => c.put(isStandalone ? e.request : "/index.html", copy));
          }
          return res;
        })
        .catch(() => caches.match((url.pathname === "/docs.html" || url.pathname === "/privacy-policy.html") ? e.request : "/index.html"))
    );
    return;
  }

  // Network-First for other same-origin static files
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(SHELL_CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
