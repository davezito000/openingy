// Offline shell + cache for card data and images.
const V = 'denik-v25';
const OCR = 'denik-ocr-1'; // reading models: big and unchanging, kept across versions
const SHELL = ['./', './index.html', './app.css', './app.js', './vision.js', './scan-worker.js', './manifest.webmanifest', './img-fallback.js', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];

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
  if (url.origin === location.origin && url.pathname.includes('/img/p/')) { e.respondWith(cacheFirst(req, '-img')); return; }
  if (url.origin === location.origin) { e.respondWith(networkFirst(req)); return; }
  if (url.hostname === 'api.tcgdex.net' || url.hostname === 'api.frankfurter.dev' || url.hostname === 'api.pokemontcg.io' || url.hostname === 'raw.githubusercontent.com') { e.respondWith(apiNetworkFirst(req, '-api')); return; }
  if (url.hostname === 'assets.tcgdex.net' || url.hostname === 'wsrv.nl' || url.hostname === 'images.scrydex.com' || url.hostname === 'fonts.gstatic.com' || url.hostname === 'cdn.jsdelivr.net' || url.hostname === 'fonts.googleapis.com') { e.respondWith(cacheFirst(req, '-img')); return; }
});

// ---- wishlist prices in the background (installed app on Android): tells when a card falls to the target price ----
const idb = () => new Promise((res, rej) => { const r = indexedDB.open('denik', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const kv = async (mode, fn) => { const db = await idb(); return new Promise((res, rej) => { const tx = db.transaction('kv', mode), q = fn(tx.objectStore('kv')); tx.oncomplete = () => { db.close(); res(q.result); }; tx.onerror = () => { db.close(); rej(tx.error); }; }); };
async function watchPrices() {
  const w = await kv('readonly', s => s.get('watch')); if (!w || !w.L || !w.L.length) return 0;
  const told = (await kv('readonly', s => s.get('told'))) || {}, next = {}, files = {}, hits = [];
  for (const x of w.L) {
    const f = files[x.f] = files[x.f] || fetch(w.url + x.f, {cache:'no-store'}).then(r => r.ok ? r.json() : null).catch(() => null), d = await f, c = d && d.c && d.c[x.c], v = c && c[c.length - 1];
    if (v == null) { if (told[x.uid]) next[x.uid] = told[x.uid]; continue; }
    const czk = v / 100 * x.k; if (czk > x.t) continue;
    next[x.uid] = x.t; if (told[x.uid] !== x.t) hits.push({n:x.n, czk}); // once per fall under the target
  }
  if (hits.length) {
    const kc = n => Math.round(n).toLocaleString('cs-CZ') + ' Kč';
    await self.registration.showNotification(hits.length === 1 ? `${hits[0].n} je za ${kc(hits[0].czk)}` : `${hits.length} karty z wishlistu zlevnily`, {body:hits.length === 1 ? 'Cena klesla na tvoji cílovou cenu nebo pod ni.' : hits.slice(0, 4).map(h => `${h.n} ${kc(h.czk)}`).join(', '), icon:'icons/icon-192.png', badge:'icons/icon-192.png', tag:'wishlist', renotify:true, data:'./#wishlist'});
  }
  await kv('readwrite', s => s.put(next, 'told')); return hits.length;
}
self.addEventListener('periodicsync', e => { if (e.tag === 'ceny') e.waitUntil(watchPrices()); });
self.addEventListener('notificationclick', e => {
  e.notification.close(); const u = new URL(e.notification.data || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({type:'window', includeUncontrolled:true}).then(L => L.length ? L[0].focus().then(c => c.navigate(u)).catch(() => self.clients.openWindow(u)) : self.clients.openWindow(u)));
});
