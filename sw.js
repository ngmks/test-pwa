// Réseau d'abord, copie locale si hors ligne.
const CACHE = 'demo-pwa-v5';
const FILES = ['./', 'style.css', 'app.js', 'demos.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'robot.svg', 'theiere.svg', 'robot.usdz'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  // Le domaine github.io est partagé entre plusieurs projets : ne supprimer que nos propres caches.
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('demo-pwa-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).catch(() => caches.open(CACHE)
    .then(c => c.match(e.request, { ignoreSearch: true }))
    .then(r => r || Response.error())));
});
self.addEventListener('push', e => {
  e.waitUntil(self.registration.showNotification('Démo PWA', { body: e.data ? e.data.text() : 'Push reçu' }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow('./'));
});
