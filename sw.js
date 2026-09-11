/* Offline shell.

   The previous version was cache-first over index.html, app.js and styles.css
   behind a cache name that was never bumped, so once a phone had loaded the
   app it kept serving that copy forever — every deploy after the first was
   invisible. This one is network-first for the app shell and only falls back
   to the cache when the network is actually unavailable, so being offline
   still works but being online means being up to date.

   CACHE still gets bumped on release; it now only decides when old entries
   are swept, not whether you ever see new code. */
const CACHE = 'shab-v2';
const SHELL = ['./', './index.html', './app.js', './styles.css',
               './icon.svg', './icon-180.png', './icon-192.png', './icon-512.png',
               './manifest.webmanifest'];

const isShell = url =>
  url.pathname.endsWith('/') ||
  /\.(html|js|css|webmanifest)$/.test(url.pathname);

self.addEventListener('install', e => {
  /* Pre-cache best-effort: one 404 should not fail the whole install. */
  e.waitUntil(caches.open(CACHE).then(c =>
    Promise.all(SHELL.map(u => c.add(u).catch(() => {})))));
  /* Take over straight away. The worker being replaced is the old cache-first
     one, which would otherwise keep serving its frozen copy of the app until
     every tab was closed — the exact problem this release exists to fix. The
     page reloads itself on controllerchange, so the swap is not seen mid-use. */
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

/* The page offers a Reload button when a new worker is waiting; this is what
   that button triggers. */
self.addEventListener('message', e => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  /* Prayer times are cached in localStorage by the app, so let them go to the
     network and simply fail closed when there is no signal. */
  if (url.origin !== location.origin) return;

  const shell = req.mode === 'navigate' || isShell(url);

  if (shell){
    e.respondWith(
      fetch(req).then(res => {
        if (res && res.ok){
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() =>
        caches.match(req).then(hit => hit || caches.match('./index.html'))
      )
    );
    return;
  }

  /* Everything else — icons, mostly — is fine served from cache and refreshed
     quietly in the background. */
  e.respondWith(
    caches.match(req).then(hit => {
      const net = fetch(req).then(res => {
        if (res && res.ok){
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});
