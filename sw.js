/* Nesco service worker.
   To force every device to refresh after a deploy, bump VERSION (e.g. 'v3').
   Updating the cache never touches your saved tasks, notes or XP (those live in localStorage). */
const VERSION = 'v2';
const CACHE = 'nesco-' + VERSION;
const CORE = ['./', './index.html', './styles.css', './app.js', './manifest.webmanifest'];
const ICONS = ['./icons/icon-192.png', './icons/icon-512.png'];
const NETWORK_TIMEOUT = 5000;

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(async c => {
      // Core files must all succeed; fresh copies only (skip the browser's HTTP cache).
      await c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })));
      // A missing icon must not break offline support.
      await Promise.all(ICONS.map(u => c.add(u).catch(() => {})));
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('nesco-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function fetchFresh(req) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), NETWORK_TIMEOUT);
    // Navigations are fetched as-is; other files bypass the HTTP cache so new code is never stale.
    const p = req.mode === 'navigate' ? fetch(req) : fetch(req, { cache: 'no-cache' });
    p.then(r => { clearTimeout(timer); resolve(r); }, err => { clearTimeout(timer); reject(err); });
  });
}

async function remember(req, res) {
  if (!res || !res.ok || res.type !== 'basic') return;
  const c = await caches.open(CACHE);
  await c.put(req, res);
}

async function handle(e) {
  const req = e.request;
  const isIcon = new URL(req.url).pathname.includes('/icons/');

  if (isIcon) { // icons rarely change: cache first
    const hit = await caches.match(req, { ignoreSearch: true });
    if (hit) return hit;
  }

  try {
    const res = await fetchFresh(req);
    e.waitUntil(remember(req, res.clone()));
    return res;
  } catch (err) {
    const hit = await caches.match(req, { ignoreSearch: true });
    if (hit) return hit;
    if (req.mode === 'navigate') {
      const page = await caches.match('./index.html');
      if (page) return page;
    }
    return new Response('Offline', { status: 503, statusText: 'Offline' });
  }
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== location.origin) return;
  e.respondWith(handle(e));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const c of list) { if ('focus' in c) return c.focus(); }
      return self.clients.openWindow('./');
    })
  );
});
                                                      
