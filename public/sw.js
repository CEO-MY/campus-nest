const CACHE_NAME = "campusnest-pwa-v4";
const IS_LOCAL_PREVIEW = ["localhost", "127.0.0.1", "[::1]"].includes(self.location.hostname);
const STATIC_ASSETS = [
  "/",
  "/manifest.json",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/login",
  "/images/hostels/photo-1555854877-bab0e564b8d5.jpg",
  "/images/hostels/photo-1560448204-e02f11c3d0e2.jpg",
  "/images/hostels/photo-1522771739844-6a9f6d5f14af.jpg",
];

const PRIVATE_ROUTE_PREFIXES = [
  "/dashboard",
  "/manager",
  "/admin",
  "/bookings",
  "/checkout",
];

self.addEventListener("install", (event) => {
  if (IS_LOCAL_PREVIEW) {
    event.waitUntil(self.skipWaiting());
    return;
  }
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(
        STATIC_ASSETS.map((url) => cache.add(url).catch(() => null))
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      );
    })
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (IS_LOCAL_PREVIEW) return;
  const { request } = event;
  if (request.method !== "GET") return;
  if (request.headers.has("range")) return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/uploads/")) return;

  // Never cache authenticated portal navigations or private API responses
  if (
    PRIVATE_ROUTE_PREFIXES.some((prefix) => url.pathname.startsWith(prefix)) ||
    (url.pathname.startsWith("/api/") && !url.pathname.startsWith("/api/rooms"))
  ) {
    return;
  }

  // Network-first with cache fallback for public API room data & public page navigations
  if (url.pathname.startsWith("/api/rooms") || request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => {
          return caches.match(request).then((cached) => {
            if (cached) return cached;
            if (request.mode === "navigate") {
              return caches.match("/");
            }
            return new Response(JSON.stringify({ error: "Offline", cached: false }), {
              status: 503,
              headers: { "Content-Type": "application/json" },
            });
          });
        })
    );
    return;
  }

  // Cache-first for local hostel images & Next static bundles
  if (url.pathname.startsWith("/images/") || url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        });
      })
    );
    return;
  }

  // Stale-while-revalidate for remaining public same-origin assets
  event.respondWith(
    caches.match(request).then((cached) => {
      const fetchPromise = fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => cached);

      return cached || fetchPromise;
    })
  );
});
