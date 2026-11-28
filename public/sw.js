/**
 * sw.js — Service worker for POS Pro
 *
 * Strategy:
 *  - On install: pre-cache the bare app shell (index.html, styles.css,
 *    app.js, manifest.json). Everything else loads lazily from the
 *    network the first time and gets cached on the fly.
 *  - For navigation requests (page loads): try cache first, fall back
 *    to network, then save the response for next time.
 *  - For same-origin static assets (JS modules, CSS, fonts): stale-
 *    while-revalidate — instant from cache, refreshed in background.
 *  - For cross-origin (Tailwind CDN, Google Fonts, ImageKit icon,
 *    API calls): always go straight to the network, never cache —
 *    those are user-data / live libraries.
 *
 * The DB stays on Neon (server-side), so this service worker only
 * caches the UI shell. The app still needs the network for data,
 * which matches how the rest of the app already behaves.
 */
const CACHE = 'pos-pro-shell-v2';
const SHELL = [
  '/',
  '/index.html',
  '/styles.css',
  '/manifest.json',
  '/src/app.js',
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(SHELL).catch(() => {}))
  );
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;          // only cache GETs

  const url = new URL(req.url);

  // Never intercept API calls — they must always hit the server.
  if (url.pathname.startsWith('/api/')) return;

  // Cross-origin (CDNs, fonts, ImageKit): network only.
  if (url.origin !== self.location.origin) return;

  // Navigations (page loads) → cache first, then network.
  if (req.mode === 'navigate') {
    e.respondWith(
      caches.match(req).then(cached =>
        cached || fetch(req).then(res => {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
          return res;
        }).catch(() => caches.match('/index.html'))
      )
    );
    return;
  }

  // Other same-origin GETs → stale-while-revalidate.
  e.respondWith(
    caches.match(req).then(cached => {
      const fetchPromise = fetch(req).then(res => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => cached);
      return cached || fetchPromise;
    })
  );
});
