// Offline shell + cache for card data and images.
const V = 'denik-v18';
const OCR = 'denik-ocr-1'; // reading models: big and unchanging, kept across versions
const SHELL = ['./', './index.html', './app.css', './app.js', './vision.js', './manifest.webmanifest', './img-fallback.js', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V + '-shell').then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => !k.startsWith(V) && k !== OCR).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

async function networkFirst(req) {
  const c = await caches.open(V + '-shell');
  // revalidate with the server (ETag) so a new version shows right away, not after the 10 min HTTP cache
  try { const r = await fetch(req, {cache: 'no-cache'}); if (r.ok) c.put(req, r.clone()); return r; }
  catch { return (await c.match(req, {ignoreSearch: true})) || (await c.match('./index.html')); }
}
async function apiNetworkFirst(req, name) {
  const c = await caches.open(V + name);
  try { const r = await fetch(req); if (r.ok) c.put(req, r.clone()); return r; }
  catch { const hit = await c.match(req); if (hit) return hit; throw new Error('offline'); }
}
async function cacheFirst(req, name) {
  const c = await caches.open(name === OCR ? OCR : V + name);
  const hit = await c.match(req.url);
  if (hit) return hit;
  try {
    const r = await fetch(req.url, {mode: 'cors', credentials: 'omit'});
    if (r.ok) c.put(req.url, r.clone());
    return r;
  } catch { return fetch(req); }
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if ((url.origin === location.origin && url.pathname.includes('/ocr/')) || url.pathname.includes('/onnxruntime-web@')) { e.respondWith(cacheFirst(req, OCR)); return; }
  if (url.origin === location.origin) { e.respondWith(networkFirst(req)); return; }
  if (url.hostname === 'api.tcgdex.net' || url.hostname === 'api.frankfurter.dev' || url.hostname === 'api.pokemontcg.io' || url.hostname === 'raw.githubusercontent.com') { e.respondWith(apiNetworkFirst(req, '-api')); return; }
  if (url.hostname === 'assets.tcgdex.net' || url.hostname === 'wsrv.nl' || url.hostname === 'images.scrydex.com' || url.hostname === 'fonts.gstatic.com' || url.hostname === 'cdn.jsdelivr.net' || url.hostname === 'fonts.googleapis.com') { e.respondWith(cacheFirst(req, '-img')); return; }
});
