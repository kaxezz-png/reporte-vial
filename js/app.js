// App del vecino: toma la foto, la ubicación y los datos de la infracción.

import { COMUNA, CAMARAS_PRUEBA, RADIO_CAMARAS_M, TIPOS_INFRACCION } from './datos.js';
import { camarasCercanas, comprimirFoto, huellaSHA256, nombreDeCalle, normalizarPatente, formatoFecha, escaparHTML } from './util.js';
import { guardarReporte, nuevoId } from './almacen.js';

const $ = (id) => document.getElementById(id);

const estado = {
  foto: null,        // imagen comprimida (data URL)
  ubicacion: null,   // { lat, lng, precision, calle, comuna, origen }
  fechaHecho: null,  // momento en que se capturó la evidencia
  camaras: [],
};

// ---------- Mapa ----------
const mapa = L.map('mapaReporte', { zoomControl: true }).setView(COMUNA.centro, COMUNA.zoom);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; OpenStreetMap',
}).addTo(mapa);

// Todas las cámaras de prueba, en gris.
for (const c of CAMARAS_PRUEBA) {
  L.circleMarker([c.lat, c.lng], { radius: 6, color: '#5b6676', weight: 2, fillOpacity: 0.6 })
    .bindTooltip(`${c.id} · ${c.nombre}`)
    .addTo(mapa);
}

let marcador = null;
let circuloRadio = null;

mapa.on('click', (e) => {
  fijarUbicacion(e.latlng.lat, e.latlng.lng, null, 'mapa');
});

// ---------- Foto ----------
$('botonFoto').addEventListener('click', () => $('campoFoto').click());

$('campoFoto').addEventListener('change', async (e) => {
  const archivo = e.target.files[0];
  if (!archivo) return;
  try {
    estado.foto = await comprimirFoto(archivo);
    estado.fechaHecho = estado.fechaHecho || new Date().toISOString();
    $('vistaFoto').src = estado.foto;
    $('vistaFoto').classList.remove('oculto');
    $('botonQuitarFoto').classList.remove('oculto');
    actualizarHora();
    ocultarMensaje();
  } catch (err) {
    mostrarMensaje(err.message, 'error');
  }
});

$('botonQuitarFoto').addEventListener('click', () => {
  estado.foto = null;
  $('campoFoto').value = '';
  $('vistaFoto').classList.add('oculto');
  $('botonQuitarFoto').classList.add('oculto');
});

// ---------- GPS ----------
$('botonGPS').addEventListener('click', () => {
  if (!('geolocation' in navigator)) {
    mostrarMensaje('Este navegador no tiene GPS. Toca el mapa para marcar el lugar.', 'error');
    return;
  }
  $('botonGPS').disabled = true;
  $('botonGPS').textContent = 'Buscando ubicación…';
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      $('botonGPS').disabled = false;
      $('botonGPS').textContent = 'Actualizar mi ubicación';
      fijarUbicacion(pos.coords.latitude, pos.coords.longitude, Math.round(pos.coords.accuracy), 'gps');
    },
    () => {
      $('botonGPS').disabled = false;
      $('botonGPS').textContent = 'Usar mi ubicación GPS';
      mostrarMensaje('No se pudo obtener el GPS. Revisa los permisos o toca el mapa para marcar el lugar.', 'error');
    },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
  );
});

async function fijarUbicacion(lat, lng, precision, origen) {
  estado.ubicacion = { lat, lng, precision, calle: 'Buscando calle…', comuna: '', origen };
  estado.fechaHecho = estado.fechaHecho || new Date().toISOString();

  if (marcador) marcador.remove();
  if (circuloRadio) circuloRadio.remove();
  marcador = L.circleMarker([lat, lng], { radius: 9, color: '#1f5fbf', weight: 3, fillOpacity: 0.9 }).addTo(mapa);
  circuloRadio = L.circle([lat, lng], { radius: RADIO_CAMARAS_M, color: '#1f5fbf', weight: 1, fillOpacity: 0.06 }).addTo(mapa);
  mapa.fitBounds(L.latLng(lat, lng).toBounds(RADIO_CAMARAS_M * 2), { padding: [10, 10], animate: false });

  $('textoPrecision').textContent = precision ? `± ${precision} m (GPS)` : 'Marcado en el mapa';
  $('textoCalle').textContent = 'Buscando calle…';
  actualizarHora();
  mostrarCamaras(lat, lng);
  ocultarMensaje();

  const { calle, comuna } = await nombreDeCalle(lat, lng);
  // Si el usuario movió el punto mientras se buscaba la calle, no sobrescribir.
  if (!estado.ubicacion || estado.ubicacion.lat !== lat || estado.ubicacion.lng !== lng) return;
  estado.ubicacion.calle = calle;
  estado.ubicacion.comuna = comuna;
  $('textoCalle').textContent = calle;
  if (comuna && !comuna.toLowerCase().includes('barnechea')) {
    mostrarMensaje(`El lugar parece estar en ${comuna}. Este piloto solo recibe reportes de Lo Barnechea.`, 'info');
  }
}

function mostrarCamaras(lat, lng) {
  estado.camaras = camarasCercanas(lat, lng);
  const lista = $('listaCamaras');
  lista.innerHTML = '';
  if (estado.camaras.length === 0) {
    lista.innerHTML = `<li>No hay cámaras de prueba a menos de ${RADIO_CAMARAS_M} m.</li>`;
  } else {
    for (const c of estado.camaras) {
      lista.insertAdjacentHTML('beforeend',
        `<li><span><b>${escaparHTML(c.id)}</b> · ${escaparHTML(c.nombre)}</span><span>${c.distancia} m</span></li>`);
    }
  }
  $('cajaCamaras').classList.remove('oculto');
}

function actualizarHora() {
  $('textoHora').textContent = estado.fechaHecho ? formatoFecha(estado.fechaHecho) : '—';
}

// ---------- Formulario ----------
const selectTipo = $('campoTipo');
selectTipo.innerHTML = '<option value="">Elige una opción</option>' +
  TIPOS_INFRACCION.map((t) => `<option>${escaparHTML(t)}</option>`).join('');

$('campoPatente').addEventListener('blur', (e) => {
  const p = normalizarPatente(e.target.value);
  if (p) e.target.value = p;
});

$('formulario').addEventListener('submit', async (e) => {
  e.preventDefault();
  ocultarMensaje();

  const patente = normalizarPatente($('campoPatente').value);
  const tipo = selectTipo.value;
  const descripcion = $('campoDescripcion').value.trim();

  if (!estado.ubicacion) return mostrarMensaje('Falta la ubicación: usa el GPS o toca el mapa.', 'error');
  if (!tipo) return mostrarMensaje('Elige el tipo de infracción.', 'error');
  if (!patente) return mostrarMensaje('La patente no tiene un formato válido (ej.: BBCC-12 o AB-1234).', 'error');
  if (!estado.foto && descripcion.length < 10) {
    return mostrarMensaje('Sin foto, describe la maniobra con al menos 10 caracteres.', 'error');
  }

  $('botonEnviar').disabled = true;
  $('botonEnviar').textContent = 'Enviando…';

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
      historial: [{ fecha: ahora, accion: 'Reporte recibido', detalle: estado.foto ? 'Enviado desde la app con foto' : 'Registrado a mano, sin foto' }],
    };
    guardarReporte(reporte);
    mostrarConfirmacion(reporte);
  } catch (err) {
    mostrarMensaje(err.message, 'error');
  } finally {
    $('botonEnviar').disabled = false;
    $('botonEnviar').textContent = 'Enviar reporte';
  }
});

function mostrarConfirmacion(r) {
  $('confId').textContent = r.id;
  $('confFecha').textContent = formatoFecha(r.fecha);
  $('confCamaras').textContent = estado.camaras.length ? estado.camaras.map((c) => c.id).join(', ') : 'Ninguna';
  $('confHuella').textContent = r.hash || 'Sin foto';
  $('formulario').classList.add('oculto');
  $('confirmacion').classList.remove('oculto');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

$('botonOtro').addEventListener('click', () => window.location.reload());

function mostrarMensaje(texto, tipo) {
  const m = $('mensaje');
  m.textContent = texto;
  m.className = `mensaje ${tipo}`;
}

function ocultarMensaje() {
  $('mensaje').className = 'mensaje oculto';
}
