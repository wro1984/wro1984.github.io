/* HUB dos apps — service worker (React / Vite)
   Fica na RAIZ ("/") para o HUB instalado abrir offline sem interferir nos
   outros apps do mesmo domínio (/CO_PROB/, /CO_Painel/, etc.). */

const VERSION = '2.0.0';
const CACHE = 'hub-v' + VERSION;

const CORE = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png'
];

const DO_HUB = new Set([...CORE, '/home', '/hub', '/help']);

// Verifica se o arquivo pertence ao HUB (arquivos fixos do CORE ou bundles do Vite em /assets/)
function pertenceAoHub(pathname) {
  return DO_HUB.has(pathname) || pathname.startsWith('/assets/');
}

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(CORE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  // Apaga apenas caches antigos do próprio HUB
  e.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('hub-v') && k !== CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);

  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname === '/hub.json') return; // sempre da rede
  if (!pertenceAoHub(url.pathname)) return; // ignora os outros apps (/CO_PROB/, etc.)

  e.respondWith(
    fetch(e.request)
      .then((r) => {
        if (r.ok) {
          const copia = r.clone();
          caches.open(CACHE).then((c) => c.put(url.pathname, copia));
        }
        return r;
      })
      .catch(() =>
        caches.match(url.pathname).then((r) => {
          if (r) return r;
          // Se for navegação offline em alguma rota do React, devolve o index.html
          if (e.request.mode === 'navigate') return caches.match('/index.html');
        })
      )
  );
});