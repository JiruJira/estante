const prefix = 'estante-' + self.registration.scope + '-';
const cacheName = prefix + 'v19';
const scope = new URL(self.registration.scope);
const assets = [
  'index.html','style.css','papel-e-tinta.css','identity.css','app.js','cloud.js','formats.js','pwa.js','manifest.webmanifest',
  'assets/logo-light.svg','assets/logo-dark.svg','assets/logo-sepia.svg','assets/favicon.svg',
  'assets/icon-192.png','assets/icon-512.png','assets/icon-maskable.png','assets/apple-touch.png',
  'assets/VarelaRound-Regular.ttf','Pavot-Regular.otf','vendor/pdf.min.mjs','vendor/pdf.worker.min.mjs'
];
const urls = new Set(assets.map(asset => new URL(asset,scope).href));
self.addEventListener('install',event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll([...urls].map(url => new Request(url,{cache:'reload'})))));
});
self.addEventListener('activate',event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(prefix) && name !== cacheName).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event => {
  const {request} = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const isHome = request.mode === 'navigate' && [scope.pathname,new URL('index.html',scope).pathname].includes(url.pathname);
  if (!isHome && !urls.has(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const cached = await cache.match(isHome ? new URL('index.html',scope).href : request);
    return cached || fetch(request);
  })());
});

