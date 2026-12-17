// Panel municipal: el funcionario revisa, contrasta con cámaras y decide.

import { COMUNA, CAMARAS_PRUEBA, RADIO_CAMARAS_M } from './datos.js';
import { camarasCercanas, huellaSHA256, formatoFecha, formatoHora, escaparHTML } from './util.js';
import { listarReportes, obtenerReporte, actualizarReporte, cargarEjemplos, borrarTodo } from './almacen.js';

const $ = (id) => document.getElementById(id);
const CLAVE_INICIO = 'reporte-vial.inicializado';

let filtro = 'todos';
let seleccionado = null;

const ESTADOS = {
  pendiente: 'Pendiente',
  confirmado: 'Confirmado',
  descartado: 'Descartado',
};

// ---------- Mapa del detalle ----------
const mapa = L.map('mapaDetalle').setView(COMUNA.centro, COMUNA.zoom);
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
function pintarLista() {
  const todos = listarReportes();
  $('numPendientes').textContent = todos.filter((r) => r.estado === 'pendiente').length;
  $('numConfirmados').textContent = todos.filter((r) => r.estado === 'confirmado').length;
  $('numDescartados').textContent = todos.filter((r) => r.estado === 'descartado').length;

  const visibles = filtro === 'todos' ? todos : todos.filter((r) => r.estado === filtro);
  const cont = $('listaReportes');
  if (visibles.length === 0) {
    cont.innerHTML = '<div class="vacio">No hay reportes en esta vista.</div>';
    return;
  }
  cont.innerHTML = visibles.map((r) => `
    <div class="item-reporte ${r.id === seleccionado ? 'seleccionado' : ''}" data-id="${escaparHTML(r.id)}">
      <div class="titulo">
        <span>${escaparHTML(r.patente)} · ${escaparHTML(r.tipo)}</span>
        <span class="etiqueta ${r.estado}">${ESTADOS[r.estado]}</span>
      </div>
      <div class="sub">${escaparHTML(formatoFecha(r.fecha))} · ${escaparHTML(r.calle)}</div>
      ${r.ejemplo ? '<span class="etiqueta ejemplo">Ejemplo</span>' : ''}
    </div>`).join('');
}

$('listaReportes').addEventListener('click', (e) => {
  const item = e.target.closest('.item-reporte');
  if (!item) return;
  seleccionar(item.dataset.id);
});

$('filtros').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  filtro = b.dataset.filtro;
  document.querySelectorAll('#filtros button').forEach((x) => x.classList.toggle('activo', x === b));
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
  $('campoNota').value = r.nota || '';

  $('detId').textContent = r.id;
  $('detEstado').textContent = ESTADOS[r.estado];
  $('detEstado').className = `etiqueta ${r.estado}`;
  $('detFecha').textContent = formatoFecha(r.fecha);
  $('detCalle').textContent = r.calle;
  $('detPrecision').textContent = r.precision ? `GPS ± ${r.precision} m` : 'Marcada en el mapa';
  $('detTipo').textContent = r.tipo;
  $('detPatente').textContent = r.patente;
  $('detDescripcion').textContent = r.descripcion || 'Sin descripción.';

  if (r.foto) {
    $('detFoto').src = r.foto;
    $('detFoto').classList.remove('oculto');
    $('detSinFoto').classList.add('oculto');
    $('botonVerificar').disabled = false;
  } else {
    $('detFoto').classList.add('oculto');
    $('detSinFoto').classList.remove('oculto');
    $('botonVerificar').disabled = true;
  }
  $('detHuella').textContent = r.hash || '—';

  // Cámaras dentro del radio (en Azure: consulta PostGIS).
  const cercanas = camarasCercanas(r.lat, r.lng);
  const desde = formatoHora(r.fecha, -2);
  const hasta = formatoHora(r.fecha, 2);
  const solicitadas = (r.historial || [])
    .filter((h) => h.accion === 'Grabación solicitada')
    .map((h) => (h.detalle || '').split(',')[0]);
  $('detCamaras').innerHTML = cercanas.length
    ? cercanas.map((c) => {
        const yaPedida = solicitadas.includes(c.id);
        return `
        <li>
          <span><b>${escaparHTML(c.id)}</b> · ${escaparHTML(c.nombre)}<br>
            <small>${c.distancia} m · ${escaparHTML(c.tipo)} · revisar ${desde} a ${hasta}</small></span>
          <button type="button" class="boton" data-camara="${escaparHTML(c.id)}" ${yaPedida ? 'disabled' : ''}>${yaPedida ? 'Solicitada' : 'Solicitar'}</button>
        </li>`;
      }).join('')
    : `<li>No hay cámaras a menos de ${RADIO_CAMARAS_M} m. Se necesita otra evidencia.</li>`;

  // Mapa: punto del reporte, radio de búsqueda y cámaras.
  capa.clearLayers();
  L.circle([r.lat, r.lng], { radius: RADIO_CAMARAS_M, color: '#1f5fbf', weight: 1, fillOpacity: 0.06 }).addTo(capa);
  const limites = L.latLng(r.lat, r.lng).toBounds(RADIO_CAMARAS_M * 2);
  L.circleMarker([r.lat, r.lng], { radius: 9, color: '#1f5fbf', weight: 3, fillOpacity: 0.9 })
    .bindTooltip('Lugar del reporte').addTo(capa);
  for (const c of CAMARAS_PRUEBA) {
    const cerca = cercanas.some((x) => x.id === c.id);
    L.circleMarker([c.lat, c.lng], {
      radius: cerca ? 7 : 5,
      color: cerca ? '#1e8a4c' : '#5b6676',
      weight: 2,
      fillOpacity: cerca ? 0.9 : 0.4,
    }).bindTooltip(`${c.id} · ${c.nombre}`).addTo(capa);
  }
  setTimeout(() => {
    mapa.invalidateSize();
    mapa.fitBounds(limites, { padding: [10, 10], animate: false });
  }, 50);

  const cerrado = r.estado !== 'pendiente';
  $('botonConfirmar').disabled = cerrado;
  $('botonDescartar').disabled = cerrado;
  $('campoNota').disabled = cerrado;

  $('detHistorial').innerHTML = (r.historial || []).slice().reverse().map((h) => `
    <li><b>${escaparHTML(h.accion)}</b><br>
      <small>${escaparHTML(formatoFecha(h.fecha))} · ${escaparHTML(h.detalle || '')}</small></li>`).join('');
}

$('detCamaras').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-camara]');
  if (!b || !seleccionado) return;
  const r = obtenerReporte(seleccionado);
  const detalle = `${b.dataset.camara}, de ${formatoHora(r.fecha, -2)} a ${formatoHora(r.fecha, 2)}`;
  actualizarReporte(seleccionado, {}, { accion: 'Grabación solicitada', detalle });
  seleccionar(seleccionado);
});

$('botonVerificar').addEventListener('click', async () => {
  const r = obtenerReporte(seleccionado);
  const msg = $('msgVerificar');
  if (!r?.foto || !r.hash) return;
  const actual = await huellaSHA256(r.foto);
  if (actual === r.hash) {
    msg.textContent = 'Integridad verificada: la foto es idéntica a la que envió el vecino.';
    msg.className = 'mensaje ok';
  } else {
    msg.textContent = 'Alerta: la foto no coincide con su huella. Pudo ser modificada.';
    msg.className = 'mensaje error';
  }
  actualizarReporte(seleccionado, {}, { accion: 'Integridad revisada', detalle: actual === r.hash ? 'La huella coincide' : 'La huella NO coincide' });
  const nota = $('campoNota').value;
  seleccionar(seleccionado);
  $('campoNota').value = nota;
  msg.className = actual === r.hash ? 'mensaje ok' : 'mensaje error';
});

function decidir(nuevoEstado) {
  if (!seleccionado) return;
  const nota = $('campoNota').value.trim();
  if (nuevoEstado === 'descartado' && nota.length < 5) {
    alertaEnLinea('Para descartar, escribe el motivo en la observación.');
    return;
  }
  actualizarReporte(seleccionado, { estado: nuevoEstado, nota }, {
    accion: nuevoEstado === 'confirmado' ? 'Infracción confirmada' : 'Reporte descartado',
    detalle: nota || 'Sin observaciones',
  });
  seleccionar(seleccionado);
}

function alertaEnLinea(texto) {
  const msg = $('msgVerificar');
  msg.textContent = texto;
  msg.className = 'mensaje error';
  $('campoNota').focus();
}

$('botonConfirmar').addEventListener('click', () => decidir('confirmado'));
$('botonDescartar').addEventListener('click', () => decidir('descartado'));

$('botonEjemplos').addEventListener('click', async () => {
  await prepararEjemplos();
  seleccionado = null;
  inicio();
});

$('botonBorrar').addEventListener('click', () => {
  if (!window.confirm('¿Borrar todos los reportes de este navegador?')) return;
  borrarTodo();
  seleccionado = null;
  $('detalle').classList.add('oculto');
  $('sinSeleccion').classList.remove('oculto');
  pintarLista();
});

// ---------- Inicio ----------
async function inicio() {
  if (!localStorage.getItem(CLAVE_INICIO)) {
    await prepararEjemplos();
    localStorage.setItem(CLAVE_INICIO, 'si');
  }
  pintarLista();
  const primero = listarReportes()[0];
  if (primero && !seleccionado) seleccionar(primero.id);
}

inicio();
