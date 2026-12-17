const CACHE_NAME = 'diceware-pwa-v18-quebec-1.2.1';
const APP_SHELL = [
  './', './manifest.webmanifest', './icon.svg', './wordlists.js', './AUDITORIA-LISTAS.md',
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
  // Pages redireciona index.html para a URL canônica. Não armazene nenhuma
  // resposta redirecionada: a navegação offline usa redirect mode manual.
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_SHELL.map(path => new Request(new URL(path, self.location.href), { redirect: 'error', cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('diceware-pwa-') && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

// Cache somente os recursos do app-shell explicitamente listados; nunca conteúdo do usuário.
const SHELL_URLS = new Set(APP_SHELL.map(path => new URL(path, self.location.href).href));
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (event.request.mode === 'navigate') {
    // Também aceita atalhos antigos que ainda apontam para index.html.
    const homePath = new URL('./', self.location.href).pathname;
    if (url.pathname !== homePath && url.pathname !== homePath + 'index.html') return;
    event.respondWith(fetch(event.request).catch(async () => {
      const canonical = await (await caches.open(CACHE_NAME)).match('./');
      if (!canonical || canonical.redirected) return Response.error();
      return canonical;
    }));
    return;
  }
  if (!SHELL_URLS.has(url.href)) return;
  event.respondWith(caches.open(CACHE_NAME).then(cache => cache.match(event.request)).then(cached => cached || fetch(event.request)));
});
