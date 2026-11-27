// Service worker – pozwala otwierać notatnik bez internetu.
// Po każdej zmianie plików aplikacji podbij numer wersji, żeby telefon pobrał nowe pliki.
const CACHE = 'notatnik-v2';

// Bez tych plików aplikacja nie ruszy offline – instalacja musi je zapisać.
const WYMAGANE = [
  './index.html'
];

// Te zapisujemy, jeśli się da – brak któregoś nie blokuje trybu offline.
const DODATKOWE = [
  './',
  './manifest.json',
  './ikona-192.png',
  './ikona-512.png'
];

// Odpowiedź po przekierowaniu (np. GitHub Pages: /Notatnik -> /Notatnik/)
// nie może być podana przy otwieraniu strony – przeglądarka ją odrzuca.
// Robimy z niej "czystą" kopię.
async function oczysc(odp) {
  if (!odp || !odp.redirected) return odp;
  const tresc = await odp.blob();
  return new Response(tresc, {
    status: odp.status,
    statusText: odp.statusText,
    headers: odp.headers
  });
}

async function zapisz(cache, url) {
  const odp = await fetch(url, { cache: 'reload' });
  if (!odp.ok) throw new Error(url + ' -> ' + odp.status);
  await cache.put(url, await oczysc(odp));
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(WYMAGANE.map((u) => zapisz(cache, u)));
    await Promise.all(DODATKOWE.map((u) => zapisz(cache, u).catch(() => {})));
    await self.skipWaiting();
  })());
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
  const klucz = czyStrona ? './index.html' : req;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const zapisane = await cache.match(klucz, { ignoreSearch: true });

    const zSieci = fetch(czyStrona ? './index.html' : req)
      .then(async (odp) => {
        if (odp && odp.ok && odp.type === 'basic') {
          const czysta = await oczysc(odp);
          await cache.put(klucz, czysta.clone());
          return czysta;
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
      const strona = await cache.match('./index.html', { ignoreSearch: true });
      if (strona) return strona;
    }
    return new Response('Brak połączenia', { status: 503, statusText: 'Offline' });
  })());
});
