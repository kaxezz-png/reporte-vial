// Panel municipal: el funcionario revisa, contrasta con cámaras y decide.

import { COMUNA, CAMARAS_PRUEBA, RADIO_CAMARAS_M, SIN_PATENTE } from './datos.js';
import { camarasCercanas, huellaSHA256, formatoFecha, formatoHora, tiempoRelativo, escaparHTML } from './util.js';
import { listarReportes, obtenerReporte, actualizarReporte, cargarEjemplos, borrarTodo } from './almacen.js';
import { iniciarLetraGrande, registrarServiceWorker } from './ui.js';
import { seguimiento } from './seguimiento.js';

const $ = (id) => document.getElementById(id);
const CLAVE_INICIO = 'reporte-vial.inicializado';

let filtro = 'pendiente';
let busqueda = '';
let seleccionado = null;

const ESTADOS = { pendiente: 'Pendiente', confirmado: 'Confirmado', descartado: 'Descartado' };

iniciarLetraGrande($('botonLetra'));
registrarServiceWorker();

// ---------- Mapa del detalle ----------
// En el celular, un dedo desplaza la página y no el mapa (se mueve con dos dedos).
const mapa = L.map('mapaDetalle', { dragging: !L.Browser.mobile }).setView(COMUNA.centro, COMUNA.zoom);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; OpenStreetMap',
}).addTo(mapa);
const capa = L.layerGroup().addTo(mapa);

// ---------- Datos de ejemplo ----------
// Las fotos de ejemplo reciben su huella al cargarse, igual que un reporte real.
async function prepararEjemplos() {
  cargarEjemplos();
  for (const r of listarReportes()) {
    if (r.ejemplo && r.foto && !r.hash) {
      actualizarReporte(r.id, { hash: await huellaSHA256(r.foto) });
    }
  }
}

// ---------- Lista ----------
function reportesVisibles() {
  const texto = busqueda.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return listarReportes().filter((r) => {
    if (filtro !== 'todos' && r.estado !== filtro) return false;
    if (!texto) return true;
    return `${r.patente}${r.id}`.toUpperCase().replace(/[^A-Z0-9]/g, '').includes(texto);
  });
}

function pintarLista() {
  const todos = listarReportes();
  $('numPendientes').textContent = todos.filter((r) => r.estado === 'pendiente').length;
  $('numConfirmados').textContent = todos.filter((r) => r.estado === 'confirmado').length;
  $('numDescartados').textContent = todos.filter((r) => r.estado === 'descartado').length;

  const visibles = reportesVisibles();
  const cont = $('listaReportes');
  if (visibles.length === 0) {
    cont.innerHTML = `<div class="vacio">${busqueda ? 'No hay reportes que coincidan con la búsqueda.' : 'No hay reportes en esta vista.'}</div>`;
    return;
  }
  cont.innerHTML = visibles.map((r) => `
    <button type="button" class="item-reporte ${r.id === seleccionado ? 'seleccionado' : ''}" data-id="${escaparHTML(r.id)}"
            aria-current="${r.id === seleccionado ? 'true' : 'false'}">
      <span class="titulo">
        <span>${escaparHTML(r.patente)} · ${escaparHTML(r.tipo)}</span>
        <span class="etiqueta ${r.estado}">${ESTADOS[r.estado]}</span>
      </span>
      <span class="sub" style="display:block">${escaparHTML(tiempoRelativo(r.fecha))} · ${escaparHTML(r.calle)}</span>
      ${r.ejemplo ? '<span class="etiqueta ejemplo">Ejemplo</span>' : ''}
    </button>`).join('');
}

$('listaReportes').addEventListener('click', (e) => {
  const item = e.target.closest('.item-reporte');
  if (!item) return;
  seleccionar(item.dataset.id);
  // En el celular, llevar la vista al detalle elegido.
  if (window.matchMedia('(max-width: 900px)').matches) {
    $('detalle').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
});

$('filtros').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  filtro = b.dataset.filtro;
  document.querySelectorAll('#filtros button').forEach((x) => x.classList.toggle('activo', x === b));
  pintarLista();
});

$('campoBuscar').addEventListener('input', (e) => {
  busqueda = e.target.value;
  pintarLista();
});

// ---------- Detalle ----------
function seleccionar(id) {
  seleccionado = id;
  const r = obtenerReporte(id);
  if (!r) return;
  pintarLista();

  $('sinSeleccion').classList.add('oculto');
  $('detalle').classList.remove('oculto');
  $('msgVerificar').className = 'mensaje oculto';
  $('msgDecision').className = 'mensaje oculto';

  $('detId').textContent = r.id;
  $('detEstado').textContent = ESTADOS[r.estado];
  $('detEstado').className = `etiqueta ${r.estado}`;
  $('detFecha').textContent = formatoFecha(r.fecha);
  $('detCalle').textContent = r.calle;
  $('detPrecision').textContent = r.precision ? `GPS ± ${r.precision} m` : 'Marcada en el mapa';
  $('detTipo').textContent = r.tipo;
  $('detPatente').textContent = r.patente === SIN_PATENTE
    ? 'No informada (revisar en la grabación)'
    : r.patente;
  $('detDescripcion').textContent = r.descripcion || 'Sin descripción.';
  $('impFecha').textContent = `Generado el ${formatoFecha(new Date().toISOString())}`;

  if (r.foto) {
    $('detFoto').src = r.foto;
    $('detFoto').classList.remove('oculto');
    $('detSinFoto').classList.add('oculto');
    $('botonVerificar').classList.remove('oculto');
  } else {
    $('detFoto').removeAttribute('src');
    $('detFoto').classList.add('oculto');
    $('detSinFoto').classList.remove('oculto');
    $('botonVerificar').classList.add('oculto');
  }
  $('detHuella').textContent = r.hash || '—';
  $('cajaHuella').classList.toggle('oculto', !r.foto);

  // Cámaras dentro del radio (en Azure: consulta PostGIS con ST_DWithin).
  const cercanas = camarasCercanas(r.lat, r.lng);
  const desde = formatoHora(r.fecha, -2);
  const hasta = formatoHora(r.fecha, 2);
  const solicitadas = (r.historial || [])
    .filter((h) => h.accion === 'Grabación solicitada')
    .map((h) => (h.detalle || '').split(',')[0]);
  const cerrado = r.estado !== 'pendiente';
  $('detCamaras').innerHTML = cercanas.length
    ? cercanas.map((c) => {
        const yaPedida = solicitadas.includes(c.id);
        return `
        <li>
          <span><b>${escaparHTML(c.id)}</b> · ${escaparHTML(c.nombre)}<br>
            <small>${c.distancia} m · ${escaparHTML(c.tipo)} · revisar de ${desde} a ${hasta}</small></span>
          <button type="button" class="boton no-imprimir" data-camara="${escaparHTML(c.id)}" ${yaPedida || cerrado ? 'disabled' : ''}>${yaPedida ? 'Solicitada' : 'Solicitar'}</button>
        </li>`;
      }).join('')
    : `<li>No hay cámaras a menos de ${RADIO_CAMARAS_M} m. Se necesita otra evidencia.</li>`;

  // Mapa: punto del reporte, radio de búsqueda y cámaras.
  capa.clearLayers();
  L.circle([r.lat, r.lng], { radius: RADIO_CAMARAS_M, color: '#1f5fbf', weight: 1, fillOpacity: 0.05, interactive: false }).addTo(capa);
  for (const c of CAMARAS_PRUEBA) {
    const cerca = cercanas.some((x) => x.id === c.id);
    L.circleMarker([c.lat, c.lng], {
      radius: cerca ? 8 : 5,
      color: cerca ? '#1b7f45' : '#4f5a69',
      weight: 2,
      fillOpacity: cerca ? 0.9 : 0.35,
    }).bindTooltip(`${c.id} · ${c.nombre}`).addTo(capa);
  }
  L.circleMarker([r.lat, r.lng], { radius: 11, color: '#1f5fbf', weight: 3, fillColor: '#1f5fbf', fillOpacity: 0.9 })
    .bindTooltip('Lugar del reporte').addTo(capa);
  const limites = L.latLng(r.lat, r.lng).toBounds(RADIO_CAMARAS_M * 2);
  setTimeout(() => {
    mapa.invalidateSize();
    mapa.fitBounds(limites, { padding: [10, 10], animate: false });
  }, 50);

  // Decisión: si el caso ya está cerrado, se muestra quién/cuándo en vez de los botones.
  $('cajaDecision').classList.toggle('oculto', cerrado);
  const derivado = (r.historial || []).some((h) => h.accion === 'Derivado a la Central 1405');
  $('botonDerivar').disabled = derivado;
  $('botonDerivar').innerHTML = derivado
    ? '<span aria-hidden="true">🛡️</span> Derivado a la Central 1405'
    : '<span aria-hidden="true">🛡️</span> Derivar a la Central 1405';
  $('impPendiente').textContent = cerrado ? '' : 'Estado: pendiente de revisión por un funcionario municipal.';
  $('casoCerrado').classList.toggle('oculto', !cerrado);
  if (cerrado) {
    const ultima = [...(r.historial || [])].reverse()
      .find((h) => h.accion === 'Infracción confirmada' || h.accion === 'Reporte descartado');
    $('casoCerrado').innerHTML = `Caso cerrado: ${escaparHTML(ESTADOS[r.estado].toLowerCase())}<br>
      <small>${escaparHTML(ultima ? formatoFecha(ultima.fecha) : '—')}</small><br>
      Observación: ${escaparHTML(r.nota || 'sin observaciones')}`;
  } else {
    $('campoNota').value = '';
  }

  // Lo que ve el vecino en "Mis reportes" (sin las notas internas).
  $('detVistaVecino').textContent = r.ejemplo
    ? 'Reporte de ejemplo: no tiene un vecino que lo siga.'
    : `Así lo ve el vecino: ${seguimiento(r).resumen}.`;

  $('detHistorial').innerHTML = (r.historial || []).slice().reverse().map((h) => `
    <li><b>${escaparHTML(h.accion)}</b><br>
      <small>${escaparHTML(formatoFecha(h.fecha))} · ${escaparHTML(h.detalle || '')}</small></li>`).join('');
}

$('detCamaras').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-camara]');
  if (!b || !seleccionado) return;
  const r = obtenerReporte(seleccionado);
  const detalle = `${b.dataset.camara}, de ${formatoHora(r.fecha, -2)} a ${formatoHora(r.fecha, 2)}`;
  const nota = $('campoNota').value;
  actualizarReporte(seleccionado, {}, { accion: 'Grabación solicitada', detalle });
  seleccionar(seleccionado);
  $('campoNota').value = nota;
});

$('botonVerificar').addEventListener('click', async () => {
  const r = obtenerReporte(seleccionado);
  if (!r?.foto || !r.hash) return;
  const nota = $('campoNota').value;
  const coincide = (await huellaSHA256(r.foto)) === r.hash;
  actualizarReporte(seleccionado, {}, {
    accion: 'Integridad revisada',
    detalle: coincide ? 'La huella coincide' : 'La huella NO coincide',
  });
  seleccionar(seleccionado);
  $('campoNota').value = nota;
  const msg = $('msgVerificar');
  msg.textContent = coincide
    ? 'Foto verificada: es idéntica a la que envió el vecino.'
    : 'Alerta: la foto no coincide con su huella. Pudo ser modificada.';
  msg.className = coincide ? 'mensaje ok' : 'mensaje error';
});

function decidir(nuevoEstado) {
  if (!seleccionado) return;
  const nota = $('campoNota').value.trim();
  if (nota.length < 5) {
    const msg = $('msgDecision');
    msg.textContent = nuevoEstado === 'confirmado'
      ? 'Escribe qué viste en la grabación antes de confirmar.'
      : 'Escribe el motivo antes de descartar.';
    msg.className = 'mensaje error';
    $('campoNota').classList.add('campo-error');
    $('campoNota').focus();
    return;
  }
  $('campoNota').classList.remove('campo-error');
  actualizarReporte(seleccionado, { estado: nuevoEstado, nota }, {
    accion: nuevoEstado === 'confirmado' ? 'Infracción confirmada' : 'Reporte descartado',
    detalle: nota,
  });
  seleccionar(seleccionado);
}

$('campoNota').addEventListener('input', () => {
  $('campoNota').classList.remove('campo-error');
  $('msgDecision').className = 'mensaje oculto';
});
// La Central 1405 de Lo Barnechea Seguridad recibe los casos que requieren
// seguimiento en terreno (por ejemplo, una conducta peligrosa que se repite).
$('botonDerivar').addEventListener('click', () => {
  if (!seleccionado) return;
  const nota = $('campoNota').value;
  actualizarReporte(seleccionado, {}, {
    accion: 'Derivado a la Central 1405',
    detalle: 'Para seguimiento de Lo Barnechea Seguridad',
  });
  seleccionar(seleccionado);
  $('campoNota').value = nota;
});
$('botonConfirmar').addEventListener('click', () => decidir('confirmado'));
$('botonDescartar').addEventListener('click', () => decidir('descartado'));
$('botonImprimir').addEventListener('click', () => {
  mapa.invalidateSize();
  window.print();
});

$('botonEjemplos').addEventListener('click', async () => {
  await prepararEjemplos();
  seleccionado = null;
  inicio();
});

$('botonBorrar').addEventListener('click', () => {
  if (!window.confirm('¿Borrar todos los reportes guardados en este navegador?')) return;
  borrarTodo();
  seleccionado = null;
  $('detalle').classList.add('oculto');
  $('sinSeleccion').classList.remove('oculto');
  pintarLista();
});

// ---------- Inicio ----------
async function inicio() {
  try {
    if (!localStorage.getItem(CLAVE_INICIO)) {
      await prepararEjemplos();
      localStorage.setItem(CLAVE_INICIO, 'si');
    }
  } catch { /* sin almacenamiento */ }
  pintarLista();
  const primero = reportesVisibles()[0] || listarReportes()[0];
  if (primero && !seleccionado) seleccionar(primero.id);
}

inicio();
