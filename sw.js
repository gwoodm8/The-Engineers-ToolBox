/* The Engineer’s Toolbox: offline cache.
 * Pages and files are served from the cache straight away and refreshed from
 * the network in the background, so the site works with no signal and picks
 * up changes on the next visit. Bump VERSION to drop old caches.
 */
const VERSION = 'tb-v5';
const CORE = [
  './', 'css/styles.css', 'js/data.js', 'js/calcs.js', 'js/view3d.js', 'js/tooling.js', 'js/app.js',
  'fonts/inter-latin.woff2', 'fonts/inter-tight-latin.woff2', 'fonts/plex-sans-latin.woff2', 'fonts/archivo-latin.woff2',
  'favicon.svg', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/apple-touch-icon.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // Every page is the same single page, cached under ./ (Cloudflare redirects /index.html to /)
  const key = req.mode === 'navigate' ? './' : req;
  e.respondWith(caches.open(VERSION).then(async cache => {
    const hit = await cache.match(key, { ignoreSearch: true });
    const net = fetch(req).then(res => {
      if (res.ok) cache.put(key, res.clone());
      return res;
    }).catch(() => hit);
    if (hit) { e.waitUntil(net); return hit; }
    return net;
  }));
});
