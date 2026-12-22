// Own files: network first (no stale JS/CSS). Versioned CDN files: cache first. Supabase is never cached.
const CACHE = 'habits-v7';
const SHELL = ['./', 'index.html', 'config.js', 'css/style.css', 'js/core.js', 'js/sync.js', 'js/ui.js', 'manifest.webmanifest', 'favicon.png', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
const LIBS = ['https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js', 'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js'];
const CDN = ['cdn.jsdelivr.net', 'cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(async c => {
  await c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })));
  await Promise.allSettled(LIBS.map(u => fetch(u, { mode: 'no-cors' }).then(r => c.put(u, r))));
}).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url), own = url.origin === location.origin;
  if (e.request.method !== 'GET' || (!own && !CDN.includes(url.hostname))) return;
  const net = () => fetch(e.request, own ? { cache: 'no-cache' } : undefined).then(res => {
    if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return res;
  });
  e.respondWith(own
    ? net().catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html')))
    : caches.match(e.request).then(r => r || net()));
});
