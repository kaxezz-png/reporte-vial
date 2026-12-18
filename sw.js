// Service worker: guarda los archivos de la app en el celular para que abra rápido
// y se pueda instalar en la pantalla de inicio.
// Estrategia "primero la red": si hay internet, siempre se usa la versión más nueva;
// si no hay, se usa la copia guardada. Así las actualizaciones llegan de inmediato.

const VERSION = 'reporte-vial-v0.7.0';
const ARCHIVOS = [
  './',
  './index.html',
  './panel.html',
  './mis-reportes.html',
  './manifest.webmanifest',
  './css/estilos.css',
  './js/app.js',
  './js/panel.js',
  './js/almacen.js',
  './js/datos.js',
  './js/util.js',
  './js/ui.js',
  './js/seguimiento.js',
  './js/mis-reportes.js',
  './vendor/leaflet/leaflet.js',
  './vendor/leaflet/leaflet.css',
  './iconos/icono-192.png',
  './iconos/icono-512.png',
  './iconos/favicon-32.png',
  './iconos/apple-touch-icon.png',
];

self.addEventListener('install', (evento) => {
  evento.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(ARCHIVOS)));
  self.skipWaiting();
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((c) => c !== VERSION).map((c) => caches.delete(c))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (evento) => {
  const { request } = evento;
  // Solo los archivos propios de la app; los mapas y las direcciones van directo a internet.
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  evento.respondWith(
    fetch(request)
      .then((respuesta) => {
        if (respuesta.ok) {
          const copia = respuesta.clone();
          caches.open(VERSION).then((cache) => cache.put(request, copia));
        }
        return respuesta;
      })
      .catch(() => caches.match(request, { ignoreSearch: true })),
  );
});
