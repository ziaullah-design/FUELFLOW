// Minimal pass-through service worker for PWA Add-to-Home-Screen support.
// Never caches API requests so live PostgreSQL and demo data always stay fresh.
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', () => {
  // Pass-through to network
});
