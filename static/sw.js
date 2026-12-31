// Cache only the public interface. Never store API or authenticated requests.
const id = 'alllink-shell-0.1.12-1';
const assets = [
  '/',
  '/static/home.css',
  '/static/app.js',
  '/static/app.webmanifest',
  ...[
    'apple.png',
    'icon.png',
    'icon-512.png',
    'logo.svg',
    'icons.js',
    'artwork.js',
    'home.webp',
    'sample.js',
    'glass.js',
    'studio.js',
    'device-models.js',
    'catalog.js',
    'sharing.js',
    'space-model.js',
    'space-render.js',
    'space.js',
    'optics.js',
  ].map(file => '/static/assets/' + file),
];
self.addEventListener('install', event =>
  event.waitUntil(caches.open(id).then(cache => cache.addAll(assets))),
);
self.addEventListener('activate', event =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith('alllink-shell-') && key !== id) await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  if (
    req.method !== 'GET' ||
    req.headers.has('Authorization') ||
    url.origin !== self.location.origin ||
    !assets.includes(url.pathname) ||
    url.search
  )
    return;
  event.respondWith(caches.open(id).then(async cache => (await cache.match(req)) || fetch(req)));
});
