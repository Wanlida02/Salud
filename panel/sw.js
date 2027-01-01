// Abre el panel sin conexión. Los datos van siempre por red; app.js guarda la última copia.
const CACHE = 'panel-v2';
const SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'calc.js', 'dibujo.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-180.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(
  // Solo borra cachés propias: la app de Hidratación comparte dominio.
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('panel-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim())
));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok) { const copia = res.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copia))); }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('./')))
  );
});
