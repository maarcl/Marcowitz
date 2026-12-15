// Guarda la app para que funcione sin conexión. Subir VERSION en cada cambio.
const VERSION = "marcowitz-v1";
const ARCHIVOS = [
  "./", "index.html", "estilos.css", "manifest.webmanifest",
  "js/mates.js", "js/datos.js", "js/diagnostico.js", "js/aprende.js", "js/graficos.js", "js/app.js",
  "iconos/icono-180.png", "iconos/icono-192.png", "iconos/icono-512.png",
  "fuentes/instrument-sans-latin-400-normal.woff2", "fuentes/instrument-sans-latin-500-normal.woff2",
  "fuentes/instrument-sans-latin-600-normal.woff2", "fuentes/ibm-plex-mono-latin-400-normal.woff2",
  "fuentes/ibm-plex-mono-latin-500-normal.woff2", "precios.json",
];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  // Los precios: primero internet (para tener los de hoy); sin conexión, los guardados.
  if (url.pathname.endsWith("precios.json")) {
    e.respondWith(fetch(e.request).then((r) => {
      const copia = r.clone();
      caches.open(VERSION).then((c) => c.put("precios.json", copia));
      return r;
    }).catch(() => caches.match("precios.json")));
    return;
  }
  // El resto: lo guardado, y si no está, internet.
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request)));
});
