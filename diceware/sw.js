const CACHE_NAME = 'diceware-pwa-v17-quebec-1.2.1';
const APP_SHELL = [
  './', './index.html', './manifest.webmanifest', './icon.svg', './wordlists.js', './AUDITORIA-LISTAS.md',
  './style.css?v=3', './app.js?v=1', './register-sw.js?v=1', '../assets/quebec/theme-head.js?v=1', '../lib/entropia-markov.js?v=1', '../lib/senhas-core.js?v=1',
  '../assets/quebec/tokens.css?v=1.2.1', '../assets/quebec/bundle.css?v=1.2.1',
  '../assets/quebec/quebec.js?v=1.2.1', '../assets/quebec/icons.svg?v=1.2.1',
  '../assets/quebec/fonts/Inter-400.woff2', '../assets/quebec/fonts/Inter-500.woff2',
  '../assets/quebec/fonts/Inter-600.woff2', '../assets/quebec/fonts/JetBrainsMono-400.woff2',
  '../assets/quebec/fonts/JetBrainsMono-600.woff2', '../assets/quebec/fonts/TeXGyreAdventor-700.woff2',
  '../assets/quebec/logos/nome_quebec.svg', '../assets/quebec/logos/nome_quebec_branco.svg',
  '../assets/quebec/logos/favicon_16.png', '../assets/quebec/logos/favicon_32.png',
  '../assets/quebec/logos/apple-touch-icon.png', '../assets/quebec/logos/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((key) => key.startsWith('diceware-pwa-') && key !== CACHE_NAME).map((key) => caches.delete(key))
    ))
  );
  self.clients.claim();
});

// Cache somente os recursos do app-shell explicitamente listados; nunca conteúdo do usuário.
const SHELL_URLS = new Set(APP_SHELL.map(path => new URL(path, self.location.href).href));
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (event.request.mode === 'navigate') {
    // A URL do documento não é persistida; as duas entradas fixas já estão no cache.
    event.respondWith(fetch(event.request).catch(() => caches.match('./index.html')));
    return;
  }
  if (!SHELL_URLS.has(url.href)) return;
  event.respondWith(caches.match(event.request).then(cached => cached || fetch(event.request)));
});
