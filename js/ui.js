// Funciones comunes a la app y al panel: letra grande, versión y modo app.

export const VERSION = '0.7.0';

const CLAVE_LETRA = 'reporte-vial.letra-grande';

// Botón "Aa": agranda toda la letra y lo recuerda para la próxima vez.
export function iniciarLetraGrande(boton) {
  const aplicar = (activa) => {
    document.documentElement.classList.toggle('letra-grande', activa);
    boton.setAttribute('aria-pressed', String(activa));
    boton.title = activa ? 'Volver a letra normal' : 'Agrandar la letra';
  };
  let activa = false;
  try { activa = localStorage.getItem(CLAVE_LETRA) === 'si'; } catch { /* sin almacenamiento */ }
  aplicar(activa);
  boton.addEventListener('click', () => {
    activa = !activa;
    aplicar(activa);
    try { localStorage.setItem(CLAVE_LETRA, activa ? 'si' : 'no'); } catch { /* sin almacenamiento */ }
  });
}

// Registra el service worker: permite instalar la app y abrirla más rápido.
export function registrarServiceWorker() {
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('./sw.js').catch(() => { /* la app funciona igual sin él */ });
  }
}

// ¿Dónde se está usando? Sirve para mostrar u ocultar la tarjeta "Instala la app".
export function dondeSeUsa() {
  const ua = navigator.userAgent;
  // Dentro del APK: Capacitor existe y además agregamos "ReporteVial/" al User-Agent.
  if (window.Capacitor?.isNativePlatform?.() || /ReporteVial\//.test(ua)) return 'app-android';
  // Ya instalada desde el navegador (pantalla de inicio).
  if (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone) return 'instalada';
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/.test(ua)) return 'iphone';
  return 'computador';
}
