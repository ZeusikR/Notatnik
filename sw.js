// Service worker – pozwala otwierać notatnik bez internetu.
// Po każdej zmianie plików aplikacji podbij numer wersji, żeby telefon pobrał nowe pliki.
const CACHE = 'notatnik-v1';

const PLIKI = [
  './',
  './index.html',
  './manifest.json',
  './ikona-192.png',
  './ikona-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(PLIKI))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((klucze) => Promise.all(
        klucze.filter((k) => k !== CACHE).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

// Najpierw z pamięci (działa od razu, także przy słabym zasięgu w sklepie),
// a w tle pobieramy świeżą wersję na następne uruchomienie.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const czyStrona = req.mode === 'navigate';

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const zapisane = await cache.match(czyStrona ? './index.html' : req, { ignoreSearch: true });

    const zSieci = fetch(req)
      .then((odp) => {
        if (odp && odp.ok) {
          cache.put(czyStrona ? './index.html' : req, odp.clone());
        }
        return odp;
      })
      .catch(() => null);

    if (zapisane) {
      event.waitUntil(zSieci);
      return zapisane;
    }

    const odp = await zSieci;
    if (odp) return odp;
    if (czyStrona) {
      const strona = await cache.match('./index.html');
      if (strona) return strona;
    }
    return new Response('Brak połączenia', { status: 503, statusText: 'Offline' });
  })());
});
