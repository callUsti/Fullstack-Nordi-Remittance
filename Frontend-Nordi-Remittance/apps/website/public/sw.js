/* eslint-disable no-restricted-globals */
// ============================================================================
// REMITWAVE SERVICE WORKER — App shell caching + offline fallback
// Never caches API responses, auth requests, WebSocket traffic, or HTML as assets.
// ============================================================================

const CACHE_NAME = "remitwave-pwa-v2";
const OFFLINE_URL = "/offline.html";
const PRECACHE_URLS = [
  "/offline.html",
  "/manifest.webmanifest",
  "/icon.svg",
  "/apple-icon.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
          return undefined;
        })
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Never intercept cross-origin, API, socket.io, or auth requests
  if (
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/socket.io")
  ) {
    return;
  }

  // Navigation requests: always network-first so users get fresh hashed asset refs
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request, { cache: "no-store" }).catch(async () => {
        const offline = await caches.match(OFFLINE_URL);
        return offline || new Response("Offline", { status: 503, headers: { "Content-Type": "text/plain" } });
      })
    );
    return;
  }

  // Static assets: cache only valid non-HTML responses (never cache SPA fallback index.html)
  if (
    url.pathname.startsWith("/assets/") ||
    /\.(?:png|jpg|jpeg|svg|gif|webp|woff2?|css|js|webmanifest)$/i.test(url.pathname)
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          const contentType = response.headers.get("content-type") || "";
          const isHtmlFallback =
            contentType.includes("text/html") &&
            (url.pathname.startsWith("/assets/") || /\.(?:css|js|mjs|json|svg|png|jpg|jpeg|webp)$/i.test(url.pathname));

          if (response.ok && !isHtmlFallback) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        });
      })
    );
  }
});
