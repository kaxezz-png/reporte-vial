// App del vecino: foto, lugar y qué pasó, en tres pasos simples.

import { COMUNA, RADIO_CAMARAS_M, TIPOS_INFRACCION, SIN_PATENTE } from './datos.js';
import {
  camarasCercanas, comprimirFoto, huellaSHA256, nombreDeCalle,
  normalizarPatente, formatearPatente, fechaAmigable, formatoFecha, escaparHTML,
} from './util.js';
import { guardarReporte, nuevoId, listarReportes } from './almacen.js';
import { iniciarLetraGrande, registrarServiceWorker, dondeSeUsa, VERSION } from './ui.js';

const $ = (id) => document.getElementById(id);
const CLAVE_INTRO = 'reporte-vial.intro-vista';
const ES_IPHONE = /iPhone|iPad|iPod/.test(navigator.userAgent);

const estado = {
  foto: null,        // imagen comprimida (data URL)
  ubicacion: null,   // { lat, lng, precision, calle, origen }
  fechaHecho: null,  // momento en que se capturó la evidencia
  camaras: [],
};

iniciarLetraGrande($('botonLetra'));
registrarServiceWorker();

// ---------- Acceso a "Mis reportes" ----------
function actualizarMisReportes() {
  const n = listarReportes().filter((r) => !r.ejemplo).length;
  $('numMisReportes').textContent = n;
  $('enlaceMisReportes').classList.toggle('oculto', n === 0);
}
actualizarMisReportes();

// ---------- Tarjeta "Instala la app" ----------
// Android: botón de descarga del APK. iPhone: cómo agregarla a la pantalla de inicio.
// Dentro de la app instalada o en el computador no se muestra.
const CLAVE_INSTALAR = 'reporte-vial.instalar-oculto';
const lugar = dondeSeUsa();
$('versionApp').textContent = `Versión ${VERSION}${lugar === 'app-android' ? ' · app Android' : ''}`;
let instalarOculto = false;
try { instalarOculto = localStorage.getItem(CLAVE_INSTALAR) === 'si'; } catch { /* sin almacenamiento */ }
if (!instalarOculto && (lugar === 'android' || lugar === 'iphone')) {
  $('tarjetaInstalar').classList.remove('oculto');
  $(lugar === 'android' ? 'instalarAndroid' : 'instalarIphone').classList.remove('oculto');
}
$('botonAhoraNo').addEventListener('click', () => {
  $('tarjetaInstalar').classList.add('oculto');
  try { localStorage.setItem(CLAVE_INSTALAR, 'si'); } catch { /* sin almacenamiento */ }
});

// ---------- Introducción (solo la primera vez) ----------
try {
  if (!localStorage.getItem(CLAVE_INTRO)) $('intro').classList.remove('oculto');
} catch { /* sin almacenamiento */ }
$('botonIntro').addEventListener('click', () => {
  $('intro').classList.add('oculto');
  try { localStorage.setItem(CLAVE_INTRO, 'si'); } catch { /* sin almacenamiento */ }
  $('botonCamara').focus();
});

// ---------- Paso 1: foto ----------
$('botonCamara').addEventListener('click', () => $('campoCamara').click());
$('botonGaleria').addEventListener('click', () => $('campoGaleria').click());
$('campoCamara').addEventListener('change', manejarFoto);
$('campoGaleria').addEventListener('change', manejarFoto);

async function manejarFoto(e) {
  const archivo = e.target.files[0];
  e.target.value = '';
  if (!archivo) return;
  try {
    estado.foto = await comprimirFoto(archivo);
    estado.fechaHecho = estado.fechaHecho || new Date().toISOString();
    $('vistaFoto').src = estado.foto;
    $('cajaFoto').classList.remove('oculto');
    $('botonesFoto').classList.add('oculto');
    actualizarHora();
    limpiar('mensajeFoto');
    actualizarChecklist();
  } catch (err) {
    aviso('mensajeFoto', err.message, 'error');
  }
}

$('botonQuitarFoto').addEventListener('click', () => {
  estado.foto = null;
  $('cajaFoto').classList.add('oculto');
  $('botonesFoto').classList.remove('oculto');
  actualizarChecklist();
});

// ---------- Paso 2: lugar ----------
// En el celular, un dedo desplaza la página y no el mapa (se mueve con dos dedos).
const mapa = L.map('mapaReporte', { dragging: !L.Browser.mobile }).setView(COMUNA.centro, COMUNA.zoom);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; OpenStreetMap',
}).addTo(mapa);
const capaLugar = L.layerGroup().addTo(mapa);

mapa.on('click', (e) => fijarUbicacion(e.latlng.lat, e.latlng.lng, null, 'mapa'));

$('botonGPS').addEventListener('click', () => {
  if (!('geolocation' in navigator)) {
    aviso('mensajeLugar', 'Este navegador no puede usar la ubicación. Toca el mapa para marcar el lugar.', 'error');
    return;
  }
  const boton = $('botonGPS');
  boton.disabled = true;
  boton.textContent = 'Buscando tu ubicación…';
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      boton.disabled = false;
      boton.innerHTML = '<span aria-hidden="true">📍</span> Actualizar mi ubicación';
      fijarUbicacion(pos.coords.latitude, pos.coords.longitude, Math.round(pos.coords.accuracy), 'gps');
    },
    () => {
      boton.disabled = false;
      boton.innerHTML = '<span aria-hidden="true">📍</span> Usar mi ubicación';
      const ayudaIphone = ES_IPHONE
        ? ' En iPhone: Ajustes → Privacidad y seguridad → Localización → Sitios web de Safari.'
        : '';
      aviso('mensajeLugar', `No pudimos saber dónde estás. Revisa que la ubicación del celular esté activada, o toca el mapa para marcar el lugar.${ayudaIphone}`, 'error');
    },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
  );
});

async function fijarUbicacion(lat, lng, precision, origen) {
  estado.ubicacion = { lat, lng, precision, calle: 'Buscando la calle…', origen };
  estado.fechaHecho = estado.fechaHecho || new Date().toISOString();

  estado.camaras = camarasCercanas(lat, lng);
  capaLugar.clearLayers();
  L.circle([lat, lng], { radius: RADIO_CAMARAS_M, color: '#1f5fbf', weight: 1, fillOpacity: 0.05, interactive: false }).addTo(capaLugar);
  for (const c of estado.camaras) {
    L.circleMarker([c.lat, c.lng], { radius: 7, color: '#1e8a4c', weight: 2, fillOpacity: 0.85 })
      .bindTooltip('Cámara municipal').addTo(capaLugar);
  }
  L.circleMarker([lat, lng], { radius: 11, color: '#1f5fbf', weight: 3, fillColor: '#1f5fbf', fillOpacity: 0.9 }).addTo(capaLugar);
  mapa.fitBounds(L.latLng(lat, lng).toBounds(RADIO_CAMARAS_M * 2), { padding: [10, 10], animate: false });

  $('textoCalle').textContent = 'Buscando la calle…';
  actualizarHora();
  limpiar('mensajeLugar');
  actualizarChecklist();

  const n = estado.camaras.length;
  const cajaCamaras = $('textoCamaras');
  cajaCamaras.textContent = n
    ? `📹 Hay ${n} ${n === 1 ? 'cámara municipal' : 'cámaras municipales'} cerca que ${n === 1 ? 'podría' : 'podrían'} confirmar tu reporte.`
    : 'No hay cámaras municipales cerca de este lugar. Igual puedes enviar el reporte.';
  cajaCamaras.classList.remove('oculto');

  const { calle, comuna, enPiloto } = await nombreDeCalle(lat, lng);
  // Si la persona movió el punto mientras se buscaba la calle, no sobrescribir.
  if (!estado.ubicacion || estado.ubicacion.lat !== lat || estado.ubicacion.lng !== lng) return;
  estado.ubicacion.calle = calle;
  $('textoCalle').textContent = calle;

  if (!enPiloto) {
    aviso('mensajeLugar', `Ese lugar parece estar en ${comuna || 'otra comuna'}. Por ahora solo se reciben reportes de Lo Barnechea.`, 'aviso');
  } else if (precision && precision > 100) {
    aviso('mensajeLugar', `La ubicación es aproximada (± ${precision} m). Si no es exacta, toca el mapa en el lugar correcto.`, 'aviso');
  }
}

function actualizarHora() {
  $('textoHora').textContent = estado.fechaHecho ? fechaAmigable(estado.fechaHecho) : '—';
}

// ---------- Paso 3: qué pasó ----------
$('listaTipos').innerHTML = TIPOS_INFRACCION.map((t, i) => `
  <label class="tipo">
    <input type="radio" name="tipo" value="${escaparHTML(t.texto)}" ${i === 0 ? 'required' : ''}>
    <span class="tipo-icono" aria-hidden="true">${t.icono}</span>
    <span class="tipo-texto">${escaparHTML(t.texto)}</span>
  </label>`).join('');

const campoPatente = $('campoPatente');
campoPatente.addEventListener('input', () => {
  campoPatente.value = formatearPatente(campoPatente.value);
  campoPatente.classList.remove('campo-error');
  actualizarChecklist();
});

$('sinPatente').addEventListener('change', (e) => {
  campoPatente.disabled = e.target.checked;
  if (e.target.checked) campoPatente.value = '';
  campoPatente.classList.remove('campo-error');
  actualizarChecklist();
});

$('formulario').addEventListener('change', actualizarChecklist);
$('campoDescripcion').addEventListener('input', actualizarChecklist);

// ---------- Lista "Antes de enviar" ----------
function revisar() {
  const descripcion = $('campoDescripcion').value.trim();
  const patente = $('sinPatente').checked ? SIN_PATENTE : normalizarPatente(campoPatente.value);
  const tipo = document.querySelector('input[name="tipo"]:checked')?.value || '';
  return {
    descripcion, patente, tipo,
    items: {
      evidencia: Boolean(estado.foto) || descripcion.length >= 10,
      lugar: Boolean(estado.ubicacion),
      tipo: Boolean(tipo),
      patente: Boolean(patente),
    },
  };
}

function actualizarChecklist() {
  const { items } = revisar();
  for (const li of document.querySelectorAll('#checklist li')) {
    const listo = items[li.dataset.item];
    li.classList.toggle('listo', listo);
    li.setAttribute('aria-label', `${li.textContent}: ${listo ? 'listo' : 'falta'}`);
  }
  $('textoOpcional').textContent = estado.foto ? '(opcional)' : '(necesario si no hay foto)';
  // Marca visual del tipo elegido (también para navegadores antiguos sin :has).
  document.querySelectorAll('.tipo').forEach((l) => l.classList.toggle('marcado', l.querySelector('input').checked));

  // Si la persona ya corrigió lo que faltaba, se quita el mensaje de error.
  if (items.evidencia && $('mensajeFoto').classList.contains('error')) limpiar('mensajeFoto');
  if (items.tipo && items.patente && $('mensajeQue').classList.contains('error')) limpiar('mensajeQue');
}

const PENDIENTES = {
  evidencia: { texto: 'Falta una foto o contar lo que pasó en el paso 3 (al menos 10 letras).', caja: 'mensajeFoto', ir: 'seccionFoto' },
  lugar: { texto: 'Falta marcar dónde pasó. Toca «Usar mi ubicación» o toca el mapa.', caja: 'mensajeLugar', ir: 'seccionLugar' },
  tipo: { texto: 'Falta elegir qué pasó.', caja: 'mensajeQue', ir: 'seccionQue' },
  patente: { texto: 'La patente no está completa. Revísala o marca «No alcancé a ver la patente».', caja: 'mensajeQue', ir: 'campoPatente' },
};

// ---------- Enviar ----------
$('formulario').addEventListener('submit', async (e) => {
  e.preventDefault();
  ['mensaje', 'mensajeFoto', 'mensajeQue'].forEach(limpiar);
  const { descripcion, patente, tipo, items } = revisar();

  const falta = Object.keys(items).find((k) => !items[k]);
  if (falta) {
    const p = PENDIENTES[falta];
    aviso(p.caja, p.texto, 'error');
    if (falta === 'patente') campoPatente.classList.add('campo-error');
    const destino = $(p.ir);
    destino.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (destino.tagName === 'INPUT') {
      setTimeout(() => {
        destino.focus();
        // El cursor queda al final, para seguir escribiendo donde se quedó.
        const fin = destino.value.length;
        destino.setSelectionRange(fin, fin);
      }, 400);
    }
    return;
  }

  const boton = $('botonEnviar');
  boton.disabled = true;
  boton.textContent = 'Enviando…';

  try {
    const hash = estado.foto ? await huellaSHA256(estado.foto) : null;
    const ahora = new Date().toISOString();
    const reporte = {
      id: nuevoId(),
      comuna: COMUNA.id,
      fecha: estado.fechaHecho || ahora,
      recibido: ahora, // En Azure, esta hora la pondrá el servidor.
      lat: estado.ubicacion.lat,
      lng: estado.ubicacion.lng,
      precision: estado.ubicacion.precision,
      origenUbicacion: estado.ubicacion.origen,
      calle: estado.ubicacion.calle,
      tipo,
      patente,
      descripcion,
      foto: estado.foto,
      hash,
      estado: 'pendiente',
      historial: [{
        fecha: ahora,
        accion: 'Reporte recibido',
        detalle: estado.foto ? 'Enviado desde la app con foto' : 'Registrado a mano, sin foto',
      }],
    };
    guardarReporte(reporte);
    actualizarMisReportes();
    mostrarConfirmacion(reporte);
  } catch (err) {
    aviso('mensaje', err.message, 'error');
  } finally {
    boton.disabled = false;
    boton.textContent = 'Enviar reporte';
  }
});

function mostrarConfirmacion(r) {
  $('confId').textContent = r.id;
  $('confFecha').textContent = formatoFecha(r.fecha);
  $('confCamaras').textContent = estado.camaras.length ? estado.camaras.map((c) => c.id).join(', ') : 'Ninguna';
  $('confHuella').textContent = r.hash || 'Sin foto';
  $('formulario').classList.add('oculto');
  const conf = $('confirmacion');
  conf.classList.remove('oculto');
  window.scrollTo({ top: 0, behavior: 'smooth' });
  conf.focus({ preventScroll: true });
}

$('botonOtro').addEventListener('click', () => window.location.reload());

// Muestra un mensaje dentro del paso donde está mirando la persona.
function aviso(cajaId, texto, tipo) {
  const caja = $(cajaId);
  caja.textContent = texto;
  caja.className = `mensaje ${tipo}`;
}

function limpiar(cajaId) {
  $(cajaId).className = 'mensaje oculto';
}

actualizarChecklist();
