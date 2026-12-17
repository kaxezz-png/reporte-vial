// Funciones de apoyo: distancias, hash de evidencia, fotos y direcciones.

import { CAMARAS_PRUEBA, RADIO_CAMARAS_M } from './datos.js';

// Distancia entre dos puntos GPS en metros (fórmula de Haversine).
export function distanciaMetros(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const rad = (g) => (g * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// Cámaras dentro del radio, de la más cercana a la más lejana.
export function camarasCercanas(lat, lng, radio = RADIO_CAMARAS_M) {
  return CAMARAS_PRUEBA
    .map((c) => ({ ...c, distancia: Math.round(distanciaMetros(lat, lng, c.lat, c.lng)) }))
    .filter((c) => c.distancia <= radio)
    .sort((a, b) => a.distancia - b.distancia);
}

// Huella digital SHA-256 de un texto (la foto en base64).
// Si la foto cambia aunque sea un píxel, la huella cambia por completo.
export async function huellaSHA256(texto) {
  const datos = new TextEncoder().encode(texto);
  const resumen = await crypto.subtle.digest('SHA-256', datos);
  return [...new Uint8Array(resumen)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Reduce la foto a un máximo de 1280 px y la convierte a JPEG (también las HEIC del iPhone),
// para que pese poco y quepa en el almacenamiento del navegador.
export function comprimirFoto(archivo, maxLado = 1280, calidad = 0.7) {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onerror = () => reject(new Error('No se pudo leer la foto'));
    lector.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('El archivo no es una imagen válida'));
      img.onload = () => {
        const escala = Math.min(1, maxLado / Math.max(img.width, img.height));
        const lienzo = document.createElement('canvas');
        lienzo.width = Math.round(img.width * escala);
        lienzo.height = Math.round(img.height * escala);
        lienzo.getContext('2d').drawImage(img, 0, 0, lienzo.width, lienzo.height);
        resolve(lienzo.toDataURL('image/jpeg', calidad));
      };
      img.src = lector.result;
    };
    lector.readAsDataURL(archivo);
  });
}

// Convierte coordenadas en nombre de calle usando OpenStreetMap (Nominatim).
// En la versión con Azure se usará Azure Maps.
export async function nombreDeCalle(lat, lng) {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=17&addressdetails=1&accept-language=es`;
  try {
    const resp = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!resp.ok) throw new Error('sin respuesta');
    const datos = await resp.json();
    const d = datos.address || {};
    const calle = d.road || d.pedestrian || d.footway || d.neighbourhood || 'Calle sin nombre';
    const numero = d.house_number ? ` ${d.house_number}` : '';
    // En Santiago, OpenStreetMap suele poner "Santiago" como ciudad y la comuna
    // en otro campo; por eso se busca primero la comuna del piloto.
    const candidatos = [d.municipality, d.town, d.city_district, d.suburb, d.city].filter(Boolean);
    const comuna = candidatos.find((v) => /barnechea/i.test(v)) || candidatos[0] || '';
    const enPiloto = Object.values(d).some((v) => /barnechea/i.test(String(v)));
    return { calle: `${calle}${numero}${comuna ? ', ' + comuna : ''}`, comuna, enPiloto };
  } catch {
    return { calle: `Coordenadas ${lat.toFixed(5)}, ${lng.toFixed(5)}`, comuna: '', enPiloto: true };
  }
}

// Patentes chilenas de autos (BBCC-12 y AB-1234) y de motos (BBC-12 y AB-123).
// Devuelve la patente con guion, o null si no tiene un formato válido.
export function normalizarPatente(texto) {
  const limpio = texto.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const m = limpio.match(/^([A-Z]{2,4})(\d{2,4})$/);
  if (!m) return null;
  const [, letras, numeros] = m;
  const valida =
    (letras.length === 4 && numeros.length === 2) ||
    (letras.length === 2 && numeros.length === 4) ||
    (letras.length === 3 && numeros.length === 2) ||
    (letras.length === 2 && numeros.length === 3);
  return valida ? `${letras}-${numeros}` : null;
}

// Agrega el guion mientras la persona escribe, para que no tenga que buscarlo.
export function formatearPatente(texto) {
  const limpio = texto.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  const m = limpio.match(/^([A-Z]{2,4})(\d+)$/);
  return m ? `${m[1]}-${m[2]}` : limpio;
}

// "hace 5 min", "hace 2 h", "hace 3 días": más fácil de leer que una fecha completa.
export function tiempoRelativo(iso) {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return 'recién';
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return `hace ${d} ${d === 1 ? 'día' : 'días'}`;
}

// "Hoy a las 05:17" o "Ayer a las 22:40".
export function fechaAmigable(iso) {
  const f = new Date(iso);
  const hoy = new Date();
  const ayer = new Date(Date.now() - 86400000);
  const hora = f.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
  if (f.toDateString() === hoy.toDateString()) return `Hoy a las ${hora}`;
  if (f.toDateString() === ayer.toDateString()) return `Ayer a las ${hora}`;
  return `${f.toLocaleDateString('es-CL')} a las ${hora}`;
}

export function formatoFecha(iso) {
  return new Date(iso).toLocaleString('es-CL', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  });
}

export function formatoHora(iso, minutos = 0) {
  return new Date(new Date(iso).getTime() + minutos * 60000)
    .toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function escaparHTML(texto) {
  return String(texto ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
