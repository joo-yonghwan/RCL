// RCL Service Worker v0.92.16b (no-store passthrough, zero stale asset caching)
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});
