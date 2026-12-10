const STATIC_CACHE = "citruslabs-pwa-static-v1";
const PRECACHE_URLS = [
  "/brand/logo-mark.png",
  "/brand/logo-lockup.png",
  "/brand/logo-wordmark.png",
  "/brand/logo-white.png",
  "/pwa/icon-180.png",
  "/pwa/icon-192.png",
  "/pwa/icon-512.png",
  "/pwa/admin-icon-180.png",
  "/pwa/admin-icon-192.png",
  "/pwa/admin-icon-512.png",
];

const OFFLINE_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
  <meta name="theme-color" content="#0B0B0B" />
  <title>CitrusLabs — Offline</title>
  <style>
    body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0B0B0B;color:#FAFAFA;font-family:-apple-system,BlinkMacSystemFont,"Plus Jakarta Sans",sans-serif;padding:24px;text-align:center}
    .card{max-width:340px;width:100%;background:#141414;border:1px solid rgba(255,255,255,0.1);border-radius:24px;padding:28px}
    h1{margin:12px 0 8px;font-size:20px;font-weight:600}
    p{margin:0 0 20px;font-size:13px;line-height:1.5;color:#A3A3A3}
    button{width:100%;height:44px;border:0;border-radius:12px;background:#FF5416;color:#fff;font-size:14px;font-weight:600;cursor:pointer}
  </style>
</head>
<body>
  <div class="card">
    <img src="/brand/logo-mark.png" alt="CitrusLabs" width="40" height="46" />
    <h1>Connection Offline</h1>
    <p>CitrusLabs could not reach the server. Check your internet connection and tap Retry.</p>
    <button onclick="location.reload()">Retry</button>
  </div>
</body>
</html>`;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== STATIC_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache authenticated SSR pages or API endpoints
  if (url.pathname.startsWith("/brand/") || url.pathname.startsWith("/pwa/")) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches
                .open(STATIC_CACHE)
                .then((cache) => cache.put(request, copy));
            }
            return res;
          })
      )
    );
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(
        () =>
          new Response(OFFLINE_HTML, {
            status: 503,
            headers: { "Content-Type": "text/html; charset=utf-8" },
          })
      )
    );
  }
});
